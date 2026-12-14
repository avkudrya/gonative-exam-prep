import type {Metadata} from 'next';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import {SupportNewRequestForm} from '../../../../../components/support';
import {Unavailable} from '../../../../../components/unavailable';
import {Link} from '../../../../../i18n/navigation';
import {requireAccount} from '../../../../../server/access';

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  return {title: (await getTranslations({locale, namespace: 'Support'}))('newTitle')};
}

/** A new support request of the signed-in account. */
export default async function NewSupportRequest({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params;
  setRequestLocale(locale);
  const account = await requireAccount(locale, '/support/new');
  if (account.unavailable) return <Unavailable locale={locale}/>;
  const t = await getTranslations({locale, namespace: 'Support'});
  return <section className="page support support-new">
    <Link className="back" href="/support">{t('back')}</Link>
    <h1>{t('newTitle')}</h1>
    <p className="lead">{t('newLead')}</p>
    <SupportNewRequestForm/>
  </section>;
}
