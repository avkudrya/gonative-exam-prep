import {NextResponse} from 'next/server';
import {productSsoRoute} from '../../../../../../packages/product-sso/route';
import {isSsoDestination, isSsoProduct} from '../../../../../../packages/product-sso/paths';
import {appOrigin, currentApp, previousApp} from '../../../../lib/hosts';
import {apiBase, cookieName} from '../../../../server/upstream';

const handler = (origin: string) => productSsoRoute({
  product: 'exams', origin, api: apiBase,
  readSession: request => request.cookies.get(cookieName)?.value,
  writeSession: (response, {token, expires}) => {
    response.cookies.set(cookieName, token, {httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires});
  },
});

const primary = handler(appOrigin());
const legacy = handler(previousApp);

export async function GET(...args: Parameters<typeof primary>) {
  const [request, context] = args;
  if (appOrigin() !== currentApp || request.headers.get('host') !== new URL(previousApp).host) return primary(...args);
  // Callbacks must see the host-only verifier on the host that started the exchange.
  if ((await context.params).step !== 'start') return legacy(...args);
  const source = request.nextUrl.searchParams.get('source');
  const to = request.nextUrl.searchParams.get('to');
  if (!isSsoProduct(source) || source === 'exams' || !isSsoDestination('exams', to)) return legacy(...args);
  const url = new URL('/api/product-sso/start', currentApp);
  url.search = new URLSearchParams({source, to}).toString();
  return NextResponse.redirect(url, {status: 307, headers: {'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer'}});
}
