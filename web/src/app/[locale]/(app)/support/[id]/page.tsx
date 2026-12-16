import type {Metadata} from 'next';
import Image from 'next/image';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import {notFound} from 'next/navigation';
import {SupportReply} from '../../../../../components/support';
import {SupportDate, SupportStateBadge} from '../../../../../components/support-view';
import {Unavailable} from '../../../../../components/unavailable';
import {Link} from '../../../../../i18n/navigation';
import {supportTicketIdPattern} from '../../../../../lib/support';
import {requireAccount} from '../../../../../server/access';
import {supportConversation} from '../../../../../server/session';

export async function generateMetadata({params}: {params: Promise<{locale: string; id: string}>}): Promise<Metadata> {
  const {locale, id} = await params;
  const t = await getTranslations({locale, namespace: 'Support'});
  return {title: supportTicketIdPattern.test(id) ? t('ticketTitle', {id}) : t('title')};
}

/** One support request: the conversation, private screenshots and an answer box. */
export default async function SupportRequest({params}: {params: Promise<{locale: string; id: string}>}) {
  const {locale, id: raw} = await params;
  setRequestLocale(locale);
  if (!supportTicketIdPattern.test(raw)) notFound();
  const id = Number(raw);
  const account = await requireAccount(locale, `/support/${id}`);
  if (account.unavailable) return <Unavailable locale={locale}/>;
  let data;
  try {
    data = await supportConversation(id);
  } catch {
    return <Unavailable locale={locale}/>;
  }
  const t = await getTranslations({locale, namespace: 'Support'});
  const back = <Link className="back" href="/support">{t('back')}</Link>;
  if (!data) {
    return <section className="page support">
      {back}
      <div className="notice-block">
        <h1>{t('notFoundTitle')}</h1>
        <p>{t('notFound')}</p>
      </div>
    </section>;
  }
  const {ticket, messages} = data;
  return <section className="page support support-conversation" aria-labelledby="support-ticket-title">
    {back}
    <header className="support-ticket-heading">
      <h1 id="support-ticket-title">{ticket.subject}</h1>
      <p className="attempt-meta">
        <SupportStateBadge locale={locale} state={ticket.state}/>
        <span>{t('ticketNumber', {id: String(ticket.id)})}</span>
        <SupportDate locale={locale} value={ticket.created_at} text={date => t('opened', {date})}/>
      </p>
    </header>
    <ol className="support-thread" aria-label={t('thread')}>
      {messages.map(message => {
        const images = message.images ?? [];
        const otherAttachments = message.attachments - images.length;

        return <li key={message.id} className="support-message" data-from={message.from}>
          <p className="support-message-heading">
            <strong>{message.from === 'me' ? t('me') : t('support')}</strong>
            <SupportDate locale={locale} value={message.created_at} withTime/>
          </p>
          {message.body && <p className="support-body">{message.body}</p>}
          {images.length > 0 && <ul className="support-images" aria-label={t('imagesLabel')}>
            {images.map(image => {
              const url = `/api/bff/support/tickets/${ticket.id}/images/${image.id}`;
              return <li key={image.id}>
                <a href={url} target="_blank" rel="noopener noreferrer">
                  <Image unoptimized src={url} width={176} height={128} alt=""/>
                  <span>{image.name}</span>
                </a>
              </li>;
            })}
          </ul>}
          {otherAttachments > 0 && <p className="support-attachments">{t('attachments', {count: otherAttachments})}</p>}
        </li>;
      })}
    </ol>
    {ticket.state === 'closed' && <p className="feedback ok support-state-note">{t('closedNote')}</p>}
    {ticket.state === 'answered' && <p className="feedback ok support-state-note">{t('answeredNote')}</p>}
    <SupportReply ticket={ticket.id}/>
  </section>;
}
