import 'server-only';

import type {z} from 'zod';
import {supportImageBytes, supportImageCount, supportImageMimes, withSupportImages} from '../lib/support-media';
import {apiBase, BackendError, visitorHeaders} from './upstream';

export const supportImagePath = /^support\/tickets\/[1-9]\d{0,9}\/images\/[1-9]\d{0,9}$/;
export const supportUploadMaxBody = supportImageBytes + 32 * 1024;

export async function supportUpload(input: z.ZodType, bytes: Uint8Array<ArrayBuffer>, contentType: string) {
  const received = await new Response(bytes, {headers: {'Content-Type': contentType}}).formData();
  const files: File[] = [];
  const fields: Record<string, string> = Object.create(null);
  for (const [key, value] of received) {
    if (key === 'files[]' && value instanceof File) files.push(value);
    else if (typeof value === 'string' && !Object.hasOwn(fields, key)) fields[key] = value;
    else throw new Error('Invalid support form');
  }
  if (!files.length || files.length > supportImageCount || files.some(file => !file.size || !supportImageMimes.includes(file.type))
      || files.reduce((total, file) => total + file.size, 0) > supportImageBytes) throw new Error('Invalid support images');

  return withSupportImages(input.parse(fields) as Record<string, string>, files);
}

/** Pass through only the authorized image body and its validated media type. */
export async function supportImage(request: Request, path: string, token: string) {
  const response = await fetch(`${apiBase().href.replace(/\/$/, '')}/${path}`, {
    headers: {...visitorHeaders(request), Authorization: `Bearer ${token}`, 'X-Client-Platform': 'web'},
    cache: 'no-store', redirect: 'error', signal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
  });
  const type = response.headers.get('content-type');
  if (!response.ok || !response.body || !type || !supportImageMimes.includes(type)) {
    await response.body?.cancel();
    throw new BackendError(response.ok ? 502 : response.status);
  }
  return new Response(response.body, {headers: {
    'Content-Type': type,
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  }});
}
