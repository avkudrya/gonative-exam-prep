/** Canonical hosts and continuation paths for the participating GoNative websites. */
export const productOrigins = {
    gonative: 'https://gonativeweb.mnemonicwords.app',
    grammar_practice: 'https://grammar.gonative.world',
    exams: 'https://exams.mnemonicwords.app',
    worksheets: process.env.NEXT_PUBLIC_TEACHER_ORIGIN === 'https://teacher.gonative.world'
        ? 'https://teacher.gonative.world' : 'https://worksheets.mnemonicwords.app',
} as const;

export type SsoProduct = keyof typeof productOrigins;

export function isSsoProduct(value: unknown): value is SsoProduct {
    return typeof value === 'string' && Object.hasOwn(productOrigins, value);
}

const locale = '/(?:en|ru|uk|es|pl|pt|de)';
const examLocale = '/(?:en|ru|uk)';
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const destinations: Record<SsoProduct, RegExp> = {
    gonative: /^\/(?:dashboard|saved|courses(?:\/[1-9]\d*(?:\/[1-9]\d*)?)?)$/,
    grammar_practice: new RegExp(`^${locale}(?:/(?:grammar|account|self-practice(?:/from-exams/${uuid})?))?$`),
    exams: new RegExp(`^${examLocale}/ielts/writing(?:/${uuid})?$`),
    worksheets: new RegExp(`^${locale}(?:/(?:library|account))?$`),
};

export function isSsoDestination(product: SsoProduct, path: unknown): path is string {
    return typeof path === 'string' && path.length <= 160 && !/[\x00-\x20\x7f]/.test(path) && destinations[product].test(path);
}

export function productSsoHref(source: SsoProduct, target: SsoProduct, path: string) {
    const origin = productOrigins[target];
    if (!isSsoDestination(target, path)) return origin;
    if (process.env.NEXT_PUBLIC_PRODUCT_SSO_ENABLED !== '1' || source === target) return `${origin}${path}`;
    return `${origin}/api/product-sso/start?${new URLSearchParams({source, to: path})}`;
}
