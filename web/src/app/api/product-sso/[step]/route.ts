import {productSsoRoute} from '../../../../../../packages/product-sso/route';
import {productOrigins} from '../../../../../../packages/product-sso/paths';
import {apiBase, cookieName} from '../../../../server/upstream';

export const GET = productSsoRoute({
  product: 'exams', origin: process.env.EXAMS_WEB_ORIGIN ?? productOrigins.exams, api: apiBase,
  readSession: request => request.cookies.get(cookieName)?.value,
  writeSession: (response, {token, expires}) => {
    response.cookies.set(cookieName, token, {httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires});
  },
});
