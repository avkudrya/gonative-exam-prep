import type {Metadata} from 'next';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import {SupportDate, SupportStateBadge} from '../../../../components/support-view';
import {Unavailable} from '../../../../components/unavailable';
import {Link} from '../../../../i18n/navigation';
import {requireAccount} from '../../../../server/access';
import {supportTickets} from '../../../../server/session';

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  return {title: (await getTranslations({locale, namespace: 'Support'}))('title')};
}

/** "My requests": every support request of the account, newest activity first. No terms consent needed. */
export default async function SupportRequests({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params;
  setRequestLocale(locale);
  const account = await requireAccount(locale, '/support');
  if (account.unavailable) return <Unavailable locale={locale}/>;
  let tickets;
  try {
    tickets = await supportTickets();
  } catch {
    return <Unavailable locale={locale}/>;
  }
  const t = await getTranslations({locale, namespace: 'Support'});
  return <section className="page support">
    <div className="writing-hero">
      <div><h1>{t('title')}</h1><p className="lead">{t('lead')}</p></div>
      <Link className="button primary" href="/support/new">{t('newRequest')}</Link>
    </div>
    {tickets.length ? <ul className="attempts support-list">
      {tickets.map(ticket => <li key={ticket.id}>
        <Link href={`/support/${ticket.id}`} className="attempt">
          <span className="attempt-title">{ticket.subject}</span>
          <span className="attempt-meta">
            <SupportStateBadge locale={locale} state={ticket.state}/>
            <span>{t('ticketNumber', {id: String(ticket.id)})}</span>
            <SupportDate locale={locale} value={ticket.last_message_at}/>
          </span>
        </Link>
      </li>)}
    </ul> : <div className="notice-block support-empty">
      <h2>{t('empty')}</h2>
      <p>{t('emptyHint')}</p>
    </div>}
  </section>;
}
