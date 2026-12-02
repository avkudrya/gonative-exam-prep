import 'server-only';
import {createHash, randomBytes} from 'node:crypto';
import {NextRequest, NextResponse} from 'next/server';
import {isSsoDestination, isSsoProduct, productOrigins, type SsoProduct} from './paths';

const proof = /^[A-Za-z0-9_-]{43}$/;
const flowLifetime = 180;
const sessionLifetime = 30 * 86400_000;

const headers = {
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
};

type IssuedSession = {token: string; expires: Date; user: unknown};

type Adapter = {
    product: SsoProduct;
    origin: string;
    api: () => URL;
    readSession: (request: NextRequest) => string | undefined | Promise<string | undefined>;
    writeSession: (response: NextResponse, session: IssuedSession) => void | Promise<void>;
};

function originOf(raw: string) {
    const url = new URL(raw);
    const local = url.protocol === 'http:' && (['localhost', '127.0.0.1'].includes(url.hostname) || url.hostname.endsWith('.localhost'));
    if ((url.protocol !== 'https:' && !local) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
        throw new Error('Invalid product SSO origin');
    }
    return url.origin;
}

function configuredOrigin(product: SsoProduct, adapter: Adapter) {
    if (adapter.product === product) return originOf(adapter.origin);
    const overrides = process.env.PRODUCT_SSO_ORIGINS ? JSON.parse(process.env.PRODUCT_SSO_ORIGINS) : {};
    return originOf(overrides[product] ?? productOrigins[product]);
}

function routeUrl(origin: string, step: string, params: Record<string, string>) {
    const url = new URL(`/api/product-sso/${step}`, origin);
    url.search = new URLSearchParams(params).toString();
    return url;
}

function redirect(url: URL) {
    return NextResponse.redirect(url, {status: 303, headers});
}

function invalid(status = 400) {
    return new NextResponse(null, {status, headers});
}

function accountConflict(path: string, request: NextRequest) {
    const locale = /^\/(en|ru|uk)\b/.exec(path)?.[1] ?? request.cookies.get('locale')?.value;
    const copy = locale === 'ru'
        ? ['ru', 'Здесь открыт другой аккаунт GoNative', 'Можете продолжить в текущем аккаунте или вернуться в исходный продукт.', 'Продолжить в текущем аккаунте']
        : locale === 'uk'
        ? ['uk', 'Тут відкрито інший обліковий запис GoNative', 'Можете продовжити в поточному обліковому записі або повернутися до вихідного продукту.', 'Продовжити в поточному обліковому записі']
        : ['en', 'A different GoNative account is signed in here', 'You can continue with the current account or return to the original product.', 'Continue with the current account'];
    // The destination has already passed the product's allowlist and contains no HTML metacharacters.
    return new NextResponse(`<!doctype html><html lang="${copy[0]}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${copy[1]}</title>
        <style>:root{color-scheme:light dark}body{margin:0;font:1rem/1.5 system-ui,sans-serif}main{max-width:34rem;margin:10vh auto;padding:1.5rem}h1{font-size:clamp(1.5rem,5vw,2rem);line-height:1.2}a{display:inline-flex;align-items:center;min-height:44px;font-weight:600;text-underline-offset:.2em}</style>
        <main><h1>${copy[1]}</h1><p>${copy[2]}</p><a href="${path}">${copy[3]}</a></main></html>`, {
        status: 409,
        headers: {...headers, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"},
    });
}

async function exchange(adapter: Adapter, operation: 'issue' | 'redeem', payload: Record<string, string>, session?: string) {
    const api = adapter.api();
    if (api.username || api.password || api.search || api.hash
        || (api.protocol !== 'https:' && !(api.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(api.hostname)))) {
        throw new Error('Invalid product SSO API');
    }
    return fetch(new URL(`/api/product-sso/${operation}`, api.origin), {
        method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: {
            Accept: 'application/json', 'Content-Type': 'application/json',
            'X-Product-SSO-Key': process.env.PRODUCT_SSO_KEY ?? '',
            ...(session ? {Authorization: `Bearer ${session}`} : {}),
        },
        body: JSON.stringify(payload),
    });
}

function pendingName(state: string, origin: string) {
    return `${origin.startsWith('https:') ? '__Host-' : ''}product-sso-${state}`;
}

function issuedSession(body: Record<string, unknown>): IssuedSession | undefined {
    if (body.status !== 'issued' || typeof body.session_token !== 'string' || !/^[\x21-\x7e]{1,3000}$/.test(body.session_token)
        || typeof body.expires_at !== 'string') return;
    const expires = Math.min(Date.parse(body.expires_at), Date.now() + sessionLifetime);
    if (!Number.isFinite(expires) || expires <= Date.now()) return;
    return {token: body.session_token, expires: new Date(expires), user: body.user};
}

export function productSsoRoute(adapter: Adapter) {
    return async (request: NextRequest, {params}: {params: Promise<{step: string}>}) => {
        const {step} = await params;
        let origin: string;
        try {
            origin = configuredOrigin(adapter.product, adapter);
        } catch {return invalid(503);}
        if (request.headers.get('host') !== new URL(origin).host) return invalid(404);
        const query = request.nextUrl.searchParams;
        const state = query.get('state');
        const enabled = (process.env.PRODUCT_SSO_KEY?.length ?? 0) >= 32;
        const cookieOptions = {httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax' as const, path: '/'};

        if (step === 'start') {
            const source = query.get('source');
            const to = query.get('to');
            if (!isSsoProduct(source) || source === adapter.product || !isSsoDestination(adapter.product, to)) return invalid();
            if (!enabled || request.cookies.getAll().filter(({name}) => name.startsWith(pendingName('', origin))).length >= 5) {
                return redirect(new URL(to, origin));
            }
            const pendingState = randomBytes(32).toString('base64url');
            const verifier = randomBytes(32).toString('base64url');
            const challenge = createHash('sha256').update(verifier).digest('base64url');
            let response: NextResponse;
            try {
                response = redirect(routeUrl(configuredOrigin(source, adapter), 'authorize', {target: adapter.product, state: pendingState, challenge}));
            } catch {return redirect(new URL(to, origin));}
            response.cookies.set(pendingName(pendingState, origin), JSON.stringify({source, to, verifier}), {...cookieOptions, maxAge: flowLifetime});
            return response;
        }

        if (!state || !proof.test(state)) return invalid();
        if (step === 'authorize') {
            const target = query.get('target');
            const challenge = query.get('challenge');
            if (!isSsoProduct(target) || target === adapter.product || !challenge || !proof.test(challenge)) return invalid();
            let destination: URL;
            try {destination = routeUrl(configuredOrigin(target, adapter), 'callback', {state});}
            catch {return invalid(503);}
            try {
                const session = enabled ? await adapter.readSession(request) : undefined;
                if (session) {
                    const response = await exchange(adapter, 'issue', {source: adapter.product, target, challenge}, session);
                    if (response.ok) {
                        const {code} = await response.json();
                        if (typeof code === 'string' && proof.test(code)) destination.searchParams.set('code', code);
                    }
                }
            } catch { /* Continue via the destination's normal entry point if SSO is unavailable. */ }
            return redirect(destination);
        }

        if (step !== 'callback') return invalid(404);
        const cookie = pendingName(state, origin);
        const raw = request.cookies.get(cookie)?.value;
        if (!raw || raw.length > 512) return invalid();
        let pending: {source: string; to: string; verifier: string};
        try {pending = JSON.parse(raw);} catch {return invalid();}
        if (!pending || !isSsoProduct(pending.source) || pending.source === adapter.product
            || !isSsoDestination(adapter.product, pending.to) || typeof pending.verifier !== 'string' || !proof.test(pending.verifier)) return invalid();

        const destination = new URL(pending.to, origin);
        const code = query.get('code');
        let response = redirect(destination);
        if (enabled && code && proof.test(code)) {
            try {
                const session = await adapter.readSession(request);
                const redeem = await exchange(adapter, 'redeem', {source: pending.source, target: adapter.product, code, verifier: pending.verifier}, session);
                if (redeem.ok) {
                    const issued = issuedSession(await redeem.json());
                    if (issued) await adapter.writeSession(response, issued);
                } else if (redeem.status === 409 && (await redeem.json()).error === 'product_sso_account_conflict') {
                    response = accountConflict(pending.to, request);
                }
            } catch {response = redirect(destination);}
        }
        response.cookies.set(cookie, '', {...cookieOptions, maxAge: 0});
        return response;
    };
}
