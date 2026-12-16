'use client';
import {useLocale, useTranslations} from 'next-intl';
import {useId, useRef, useState, useSyncExternalStore, type FormEvent} from 'react';
import {useRouter} from '../i18n/navigation';
import {bff} from '../lib/bff-client';
import {withSupportImages} from '../lib/support-media';
import {SupportScreenshotField} from './support-screenshot-field';
import {
  supportConversationSchema, supportMessageMax, supportNewMessageMin, supportNewTicketInput, supportReplyInput, supportSendError,
  supportSubjectMax, type SupportErrorKey,
} from '../lib/support';

/*
 * "My requests" forms: a new request and an answer in a conversation. The session proves the account,
 * so there is no name, email or captcha. Message texts are personal data: sent once, never logged or stored here.
 */

const noSubscription = () => () => {};
const supportTopics = ['account', 'subscription', 'examPractice', 'results', 'technical', 'suggestion', 'other', 'custom'] as const;
type SupportTopic = typeof supportTopics[number];

/** Sending waits for hydration: a form submitted before it would put the text into the URL. */
function useHydrated() {
  return useSyncExternalStore(noSubscription, () => true, () => false);
}

function MessageField({label, value, onChange, minLength, busy, rows}: {
  label: string; value: string; onChange: (value: string) => void; minLength: number; busy: boolean; rows: number;
}) {
  const t = useTranslations('Support');
  const locale = useLocale();
  const id = useId();
  const number = new Intl.NumberFormat(locale);
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <textarea id={id} name="message" required minLength={minLength} maxLength={supportMessageMax} rows={rows} value={value}
      placeholder={t('privacyNote')} aria-describedby={`${id}-limit`} readOnly={busy} onChange={event => onChange(event.target.value)}/>
    <p className="hint support-count" aria-hidden="true">{number.format(value.length)} / {number.format(supportMessageMax)}</p>
    <span id={`${id}-limit`} className="sr-only">{t('messageLimit', {max: supportMessageMax})} {t('privacyNote')}</span>
  </div>;
}

/** /support/new: a subject and a message; on success the new conversation opens. */
export function SupportNewRequestForm() {
  const t = useTranslations('Support');
  const locale = useLocale();
  const router = useRouter();
  const hydrated = useHydrated();
  const [topic, setTopic] = useState<SupportTopic | ''>('');
  const [customSubject, setCustomSubject] = useState('');
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SupportErrorKey>();
  const sending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated || sending.current || preparing) return;
    const subject = topic === 'custom' ? customSubject : topic ? t(`topics.${topic}`) : '';
    const input = supportNewTicketInput.safeParse({subject, message, locale});
    if (!input.success) {
      setError('invalid');
      return;
    }
    sending.current = true;
    setBusy(true);
    setError(undefined);
    const result = await bff('support/tickets', {body: withSupportImages(input.data, files)});
    const data = result.ok ? supportConversationSchema.safeParse(result.data) : null;
    if (!data?.success) {
      setError(result.ok ? 'failed' : supportSendError(result.status));
      sending.current = false;
      setBusy(false);
      return;
    }
    // The button stays busy until the conversation page replaces this one: no second request.
    router.push(`/support/${data.data.ticket.id}`);
  }

  return <form className="card support-form" method="post" onSubmit={submit} aria-busy={busy}>
    <div className="field">
      <label htmlFor="support-topic">{t('topic')}</label>
      <select id="support-topic" required value={topic} disabled={busy}
        onChange={event => { setTopic(event.target.value as SupportTopic | ''); setError(undefined); }}>
        <option value="" disabled>{t('chooseTopic')}</option>
        {supportTopics.map(value => <option key={value} value={value}>{t(`topics.${value}`)}</option>)}
      </select>
    </div>
    {topic === 'custom' && <div className="field">
      <label htmlFor="support-subject">{t('subject')}</label>
      <input id="support-subject" name="subject" required maxLength={supportSubjectMax} autoComplete="off" value={customSubject} readOnly={busy}
        onChange={event => { setCustomSubject(event.target.value); setError(undefined); }}/>
    </div>}
    <MessageField label={t('message')} value={message} minLength={supportNewMessageMin} busy={busy} rows={8}
      onChange={value => { setMessage(value); setError(undefined); }}/>
    <SupportScreenshotField files={files} onChange={setFiles} busy={busy || !hydrated} onPreparing={setPreparing}/>
    {error && <p className="feedback error" role="alert">{t(`errors.${error}`)}</p>}
    <button className="button primary" type="submit" disabled={!hydrated || busy || preparing}>{t('send')}</button>
  </form>;
}

/** The answer box under a conversation; writing into a solved request reopens it. */
export function SupportReply({ticket}: {ticket: number}) {
  const t = useTranslations('Support');
  const router = useRouter();
  const hydrated = useHydrated();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SupportErrorKey>();
  const [sent, setSent] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [preparing, setPreparing] = useState(false);
  const sending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated || sending.current || preparing) return;
    setSent(false);
    const input = supportReplyInput.safeParse({message});
    if (!input.success) {
      setError('invalid');
      return;
    }
    sending.current = true;
    setBusy(true);
    setError(undefined);
    const result = await bff(`support/tickets/${ticket}/messages`, {body: withSupportImages(input.data, files)});
    sending.current = false;
    setBusy(false);
    if (!result.ok) {
      setError(supportSendError(result.status));
      return;
    }
    setMessage('');
    setFiles([]);
    setSent(true);
    // The page reads the conversation again: the new message and the reopened state.
    router.refresh();
  }

  return <form className="card support-form support-reply" method="post" onSubmit={submit} aria-busy={busy}>
    <MessageField label={t('reply')} value={message} minLength={1} busy={busy} rows={4}
      onChange={value => { setMessage(value); setSent(false); setError(undefined); }}/>
    <SupportScreenshotField files={files} onChange={next => { setFiles(next); setSent(false); }} busy={busy || !hydrated} onPreparing={setPreparing}/>
    <p className="sr-only" role="status">{sent ? t('replySent') : ''}</p>
    {sent && <p className="feedback ok" aria-hidden="true">{t('replySent')}</p>}
    {error && <p className="feedback error" role="alert">{t(`errors.${error}`)}</p>}
    <button className="button primary" type="submit" disabled={!hydrated || busy || preparing}>{t('sendReply')}</button>
  </form>;
}
