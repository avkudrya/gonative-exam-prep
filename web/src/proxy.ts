import createMiddleware from 'next-intl/middleware';
import {NextResponse, type NextRequest} from 'next/server';
import {routing} from './i18n/routing';
import {applicationOrigin, appOrigin, currentApp, currentLanding, isGuidePath, isPublicPath,
  landingExamFor, landingOrigin, previousApp, previousLanding, publicIndexing} from './lib/hosts';
import {safeReturnPath} from './lib/return-path';

const internationalize = createMiddleware(routing);

function closed(response: NextResponse) {
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

// Only navigation crosses hosts. Never replay a form, a proof or an SSO exchange.
function move(request: NextRequest, origin: string, temporary: boolean) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return closed(new NextResponse(null, {status: 405}));
  }
  const url = new URL(origin);
  url.pathname = request.nextUrl.pathname;
  for (const [key, value] of request.nextUrl.searchParams) {
    if (/^utm_(source|medium|campaign|term|content|id)$/.test(key) ||
        (key === 'exam' && value === 'ielts') || (key === 'next' && safeReturnPath(value))) {
      url.searchParams.append(key, value);
    }
  }
  const response = NextResponse.redirect(url, temporary ? 307 : 308);
  response.headers.set('Referrer-Policy', 'no-referrer');
  if (temporary) response.headers.set('Cache-Control', 'private, no-store');
  return closed(response);
}

export default function proxy(request: NextRequest) {
  const {pathname} = request.nextUrl;
  const host = request.headers.get('host');
  if (landingExamFor(host)) {
    const moved = 'https://' + host === previousLanding && landingOrigin() === currentLanding;
    if (!isPublicPath(pathname)) return move(request, appOrigin(), moved);
    if (moved) return move(request, currentLanding, true);
    const response = internationalize(request);
    return publicIndexing() ? response : closed(response);
  }

  const app = applicationOrigin(host);
  if (!app) return closed(new NextResponse(null, {status: 404}));
  const moved = app === previousApp && appOrigin() === currentApp;
  if (isGuidePath(pathname)) return move(request, landingOrigin(), moved);
  // Old email links and sessions complete on their original host. Keep their BFF writes same-origin.
  if (moved && !request.cookies.has('__Host-exams') &&
      !/^\/(?:[a-z]{2}\/)?(?:activate|reset-password)\/?$/.test(pathname) &&
      (request.method === 'GET' || request.method === 'HEAD')) {
    return move(request, currentApp, true);
  }
  return closed(internationalize(request));
}

export const config = {matcher: '/((?!api|_next|.*\\..*).*)'};
