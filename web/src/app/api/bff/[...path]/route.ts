import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {identitySchema} from '../../../../lib/api/schemas';
import {requestKeyPattern, resolve, sessionPaths} from '../../../../server/bff-routes';
import {trustedRequestOrigin} from '../../../../server/request-origin';
import {supportImage, supportImagePath, supportUpload, supportUploadMaxBody} from '../../../../server/support-media';
import {applicationOrigin, landingExamFor} from '../../../../lib/hosts';
import {backend, backendForm, BackendError, cookieName, visitorHeaders} from '../../../../server/upstream';

/*
 * Browser → BFF → MultiAdmin `api/exam/*`. The session token stays in an httpOnly cookie of this host;
 * responses carry only the projections listed in `bff-routes.ts`. Nothing here logs request or
 * response bodies: essays are personal data (AGENTS.md rule 4).
 */

const cookieOptions = {httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/'};
const MAX_SESSION_DAYS = 30;

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {status, headers: {'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer'}});
}

function clearSession(response: NextResponse) {
  response.cookies.set(cookieName, '', {...cookieOptions, maxAge: 0});
  return response;
}

/** A generic code for errors without a safe backend reason. */
function genericError(status: number) {
  switch (status) {
    case 401: return 'unauthenticated';
    case 403: return 'forbidden';
    case 404: return 'not_found';
    case 409: return 'conflict';
    case 413: return 'too_large';
    case 422: return 'invalid_input';
    case 429: return 'rate_limited';
    default: return 'unavailable';
  }
}

async function readBody(req: NextRequest, limit: number) {
  const reader = req.body?.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  if (reader) {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  }
  return new Uint8Array(Buffer.concat(chunks));
}

async function handle(req: NextRequest, {params}: {params: Promise<{path: string[]}>}) {
  // Landing hosts have no accounts: the BFF answers only on the application host.
  const host = req.headers.get('host');
  if (landingExamFor(host) || !applicationOrigin(host)) return reply({error: 'not_found'}, 404);
  const path = (await params).path.join('/');
  const token = req.cookies.get(cookieName)?.value;
  if (req.method === 'GET' && supportImagePath.test(path) && !req.nextUrl.search) {
    if (!token) return reply({error: 'unauthenticated'}, 401);
    try {
      return await supportImage(req, path, token);
    } catch (error) {
      const status = error instanceof BackendError && [401, 403, 404, 429].includes(error.status) ? error.status : 502;
      return reply({error: genericError(status)}, status);
    }
  }

  const route = resolve(path, req.method, req.nextUrl.searchParams);
  if (!route) return reply({error: 'not_found'}, 404);

  const writing = route.input !== undefined || req.method !== 'GET';
  if (writing) {
    // Next may normalize the dev URL to localhost even when the browser opened 127.0.0.1.
    const requestOrigin = host ? `${req.nextUrl.protocol}//${host}` : req.nextUrl.origin;
    if (!trustedRequestOrigin(req.headers.get('origin'), requestOrigin) || req.headers.get('sec-fetch-site') === 'cross-site') {
      return reply({error: 'forbidden'}, 403);
    }
  }
  if (route.authenticated && !token) return reply({error: 'unauthenticated'}, 401);
  const key = req.headers.get('idempotency-key');
  if (route.requestKey && (!key || !requestKeyPattern.test(key))) return reply({error: 'invalid_input'}, 422);

  // P7.12: a Speaking answer — a new form of the checked parts only is forwarded; nothing of it is logged.
  if (route.form) {
    if (!token) return reply({error: 'unauthenticated'}, 401);
    if (!req.headers.get('content-type')?.startsWith('multipart/form-data')) return reply({error: 'invalid_input'}, 415);
    const length = Number(req.headers.get('content-length') ?? 'NaN');
    if (!Number.isFinite(length) || length > (route.maxBody ?? 0)) return reply({error: 'too_large'}, 413);
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return reply({error: 'invalid_input'}, 422);
    }
    const allowed = new Set([route.form.file, ...Object.keys(route.form.fields)]);
    const file = form.get(route.form.file);
    const type = file instanceof Blob ? file.type.split(';')[0].trim().toLowerCase() : '';
    if ([...form.keys()].some(k => !allowed.has(k)) || !(file instanceof Blob) || file.size < 1 || file.size > route.form.maxFileBytes || !route.form.types.includes(type)) {
      return reply({error: 'invalid_input'}, 422);
    }
    const out = new FormData();
    out.append(route.form.file, new Blob([await file.arrayBuffer()], {type: file.type}), type.endsWith('mp4') || type.endsWith('m4a') || type.endsWith('aac') ? 'answer.m4a' : 'answer.webm');
    for (const [name, pattern] of Object.entries(route.form.fields)) {
      const value = form.get(name);
      if (value === null) continue;
      if (typeof value !== 'string' || !pattern.test(value)) return reply({error: 'invalid_input'}, 422);
      out.append(name, value);
    }
    try {
      const output = route.output(await backendForm(route.upstream, out, token, {maxBytes: route.maxBytes, timeoutMs: route.timeoutMs, headers: visitorHeaders(req)}));
      return reply(output.data, output.status);
    } catch (error) {
      const status = error instanceof BackendError ? error.status : 502;
      const reason = error instanceof BackendError ? error.reason : undefined;
      const shown = [401, 403, 404, 409, 413, 422, 429].includes(status) ? status : 503;
      const response = reply({error: reason ?? genericError(status)}, shown);
      if (status === 401) clearSession(response);
      return response;
    }
  }

  let data: unknown;
  if (route.input) {
    const contentType = req.headers.get('content-type') ?? '';
    const multipart = route.supportUpload && contentType.startsWith('multipart/form-data;');
    if (!multipart && !contentType.startsWith('application/json')) return reply({error: 'invalid_input'}, 415);
    try {
      const body = await readBody(req, multipart ? supportUploadMaxBody : route.maxBody ?? 16384);
      if (body === null) return reply({error: 'too_large'}, 413);
      data = multipart
        ? await supportUpload(route.input, body, contentType)
        : route.input.parse(JSON.parse(new TextDecoder().decode(body) || '{}'));
    } catch {
      return reply({error: 'invalid_input'}, 422);
    }
  }

  try {
    const options = {
      maxBytes: route.maxBytes,
      timeoutMs: route.timeoutMs,
      headers: {...visitorHeaders(req), ...route.headers, ...(route.requestKey && key ? {'Idempotency-Key': key} : {})},
    };
    const result = data instanceof FormData && token
      ? await backendForm(route.upstream, data, token, options)
      : await backend(route.upstream, req.method, data, route.authenticated ? token : undefined, options);
    if (sessionPaths.has(path)) {
      const session = z.object({
        session_token: z.string().min(1).max(3000).regex(/^[\x21-\x7e]+$/),
        expires_at: z.string().datetime({offset: true}),
      }).parse(result);
      const expires = new Date(Math.min(Date.parse(session.expires_at), Date.now() + MAX_SESSION_DAYS * 86400000));
      if (expires.getTime() <= Date.now()) throw new BackendError(502);
      const response = reply(identitySchema.parse(result));
      response.cookies.set(cookieName, session.session_token, {...cookieOptions, expires});
      return response;
    }
    if (path === 'auth/logout') return clearSession(reply({status: 'signed_out'}));
    if (path === 'auth/password') {
      z.object({status: z.literal('password_changed')}).parse(result);
      return clearSession(reply({status: 'password_changed'}));
    }
    if (path === 'account') return clearSession(reply({status: 'account_closed'}, 202));
    // The Exams membership is gone with the data: the next visit starts from sign-in.
    if (path === 'data') return clearSession(reply({status: 'exams_data_deleted'}));
    const output = route.output(result);
    return reply(output.data, output.status);
  } catch (error) {
    const status = error instanceof BackendError ? error.status : 502;
    const reason = error instanceof BackendError ? error.reason : undefined;
    const retryAfter = error instanceof BackendError ? error.retryAfter : undefined;
    const shown = [401, 403, 404, 409, 413, 422, 429].includes(status) ? status : 503;
    const response = reply({error: reason ?? genericError(status), ...(retryAfter ? {retry_after: retryAfter} : {})}, shown);
    if (status === 401 && route.authenticated) clearSession(response);
    return response;
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
