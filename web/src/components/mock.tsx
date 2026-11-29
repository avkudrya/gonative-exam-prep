'use client';
import {useFormatter, useTranslations} from 'next-intl';
import {useCallback, useEffect, useRef, useState} from 'react';
import {Link, useRouter} from '../i18n/navigation';
import type {MockExam, MockIndex} from '../lib/api/schemas';
import {bff} from '../lib/bff-client';

/*
 * PLAN 5.4: the full mock exam. Listening → Reading → Writing run in a row on the strict timer in their own screens; each sends
 * the learner back here, and the next part starts at once. Then Speaking within days, or finish without it. The summary is by
 * part — approximate ranges only (ADR-003), no overall band, nothing for Speaking.
 */
const EXAMS = ['ielts-academic', 'ielts-general-training'] as const;
const PARTS = ['listening', 'reading', 'writing', 'speaking'] as const;
type Part = typeof PARTS[number];
const band = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

/** The screen of the part the learner is in now, or null. */
function runningHref(m: MockExam): string | null {
  if (m.status !== 'started') return null;
  if (m.stage === 'listening' && m.listening?.status === 'started') return `/ielts/listening/${m.listening.uuid}`;
  if (m.stage === 'reading' && m.reading?.status === 'started') return `/ielts/reading/${m.reading.uuid}`;
  if (m.stage === 'writing' && m.writing?.status === 'started') return `/ielts/writing/simulation/${m.writing.uuid}`;
  if (m.stage === 'speaking' && m.speaking?.status === 'started') return `/ielts/speaking/${m.speaking.uuid}`;
  return null;
}

export function MockStart({index, soundCheck}: {index: MockIndex; soundCheck: {text: string; url: string} | null}) {
  const t = useTranslations('Mock');
  const format = useFormatter();
  const router = useRouter();
  const [exam, setExam] = useState<string>(index.exam_key);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const blockers = index.blockers[exam] ?? [];

  async function start() {
    setBusy(true);
    setError('');
    const result = await bff<{mock_exam: MockExam}>('mock-exams', {body: {exam_key: exam}});
    if (!result.ok) {
      setBusy(false);
      setError(result.error === 'exams_mock_blocked' ? t('errors.blocked') : t('errors.generic'));
      router.refresh();
      return;
    }
    router.push(`/ielts/mock/${result.data.mock_exam.uuid}?continue=1`);
  }

  return <section className="page mock">
    <h1>{t('title')}</h1>
    <p className="lead">{t('lead')}</p>
    {index.open ? <div className="notice-block">
      <p>{t('openNotice')}</p>
      <Link className="button primary" href={`/ielts/mock/${index.open.uuid}`}>{t('continue')}</Link>
    </div> : !index.enabled ? <p className="notice-block">{t('off')}</p> : <>
      <ol className="mock-plan">
        <li>{t('plan.listening')}</li>
        <li>{t('plan.reading')}</li>
        <li>{t('plan.writing')}</li>
        <li>{t('plan.speaking', {days: index.speaking_days})}</li>
      </ol>
      <p className="hint">{t('rules', {minutes: index.resume_minutes})}</p>
      <p className="hint">{t('limits')}</p>
      <fieldset className="choice">
        <legend>{t('exam')}</legend>
        {EXAMS.map(e => <label key={e}><input type="radio" name="exam" value={e} checked={exam === e} onChange={() => setExam(e)}/> {t(`exams.${e}`)}</label>)}
      </fieldset>
      {soundCheck && <div className="mock-sound">
        <p>{t('soundCheck')}</p>
        <audio controls preload="none" src={soundCheck.url}/>
      </div>}
      {blockers.length > 0 && <ul className="feedback error" role="alert">{blockers.map(b => <li key={b}>{t(`blockers.${b}`)}</li>)}</ul>}
      {error && <p className="feedback error" role="alert">{error}</p>}
      <button type="button" className="button primary" disabled={busy || blockers.length > 0} onClick={() => void start()}>{busy ? t('starting') : t('start')}</button>
    </>}
    {index.mock_exams.length > 0 && <section aria-labelledby="mock-past" className="recent">
      <h2 id="mock-past">{t('pastTitle')}</h2>
      <ul className="attempts">{index.mock_exams.map(m => <li key={m.uuid}>
        <Link href={`/ielts/mock/${m.uuid}`}><span>{t(`exams.${m.exam_key}`)} · {m.created_at ? format.dateTime(new Date(m.created_at), {day: 'numeric', month: 'short'}) : ''}</span>
          <span>{t(`status.${m.status}`)}</span></Link>
      </li>)}</ul>
    </section>}
  </section>;
}

export function MockRunner({initial, autoContinue}: {initial: MockExam; autoContinue: boolean}) {
  const t = useTranslations('Mock');
  const sp = useTranslations('Speaking');
  const format = useFormatter();
  const router = useRouter();
  const [mock, setMock] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const advanced = useRef(false);
  const date = (iso: string | null) => (iso ? format.dateTime(new Date(iso), {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'}) : '');

  const call = useCallback(async (action: 'next' | 'speaking' | 'skip' | 'abandon') => {
    setBusy(true);
    setError('');
    const result = await bff<{mock_exam: MockExam}>(`mock-exams/${initial.uuid}/${action}`, {method: 'POST', body: {}});
    setBusy(false);
    if (!result.ok) {
      setError(result.error === 'exams_speaking_notice_required' ? 'notice' : result.error === 'exams_speaking_quota_exhausted' ? 'speakingQuota' : 'generic');
      return null;
    }
    setMock(result.data.mock_exam);
    return result.data.mock_exam;
  }, [initial.uuid]);

  // On open: move on when the part before is done (or its strict time is up); straight into the next part after a submit.
  useEffect(() => {
    if (advanced.current || initial.status !== 'started') return;
    advanced.current = true;
    void call('next').then(next => {
      const href = next && runningHref(next);
      if (href && autoContinue && next.stage !== 'speaking') router.push(href);
    });
  }, [initial.status, autoContinue, call, router]);

  // While feedback is on its way, look again now and then.
  const waiting = mock.writing?.summary?.status === 'pending' || mock.speaking?.status === 'queued' || mock.speaking?.status === 'running';
  useEffect(() => {
    if (!waiting) return;
    const tick = setInterval(async () => {
      const result = await bff<{mock_exam: MockExam}>(`mock-exams/${initial.uuid}`);
      if (result.ok) setMock(result.data.mock_exam);
    }, 20000);
    return () => clearInterval(tick);
  }, [waiting, initial.uuid]);

  async function speaking() {
    const next = await call('speaking');
    const href = next && runningHref(next);
    if (href) router.push(href);
  }

  async function leave() {
    if (!window.confirm(t('leaveConfirm'))) return;
    await call('abandon');
  }

  const href = runningHref(mock);
  const state = (part: Part): 'done' | 'current' | 'next' | 'skipped' => {
    const at = PARTS.indexOf(part);
    const stage = mock.stage === 'done' ? PARTS.length : PARTS.indexOf(mock.stage as Part);
    if (part === 'speaking' && mock.speaking_skipped) return 'skipped';
    if (part === 'speaking' && mock.stage === 'done') return mock.speaking ? 'done' : 'skipped';
    if (mock.status !== 'started' && at >= stage) return 'skipped';
    return at < stage ? 'done' : at === stage ? 'current' : 'next';
  };

  return <section className="page mock">
    <Link className="back" href="/ielts/mock">{t('back')}</Link>
    <p className="eyebrow">{t(`exams.${mock.exam_key}`)}</p>
    <h1>{mock.status === 'started' ? t('title') : t('summaryTitle')}</h1>
    {mock.status !== 'started' && <p className={`notice-block mock-${mock.status}`} role="status">{t(`ended.${mock.status}`)}</p>}
    {mock.status === 'started' && <div className="mock-now" role="status">
      {href ? <>
        <p>{t('now', {part: t(`parts.${mock.stage}`)})}</p>
        <Link className="button primary" href={href}>{t('continuePart', {part: t(`parts.${mock.stage}`)})}</Link>
      </> : mock.stage === 'speaking' ? <>
        <p>{t('speakingWindow', {date: date(mock.speaking_until)})}</p>
        <div className="actions">
          <button type="button" className="button primary" disabled={busy} onClick={() => void speaking()}>{t('startSpeaking')}</button>
          <button type="button" className="button" disabled={busy} onClick={() => void call('skip')}>{t('skipSpeaking')}</button>
        </div>
      </> : <button type="button" className="button primary" disabled={busy} onClick={() => void call('next')}>{t('continue')}</button>}
      {error && <p className="feedback error" role="alert">{t(`errors.${error}`)}
        {error === 'notice' && <> <Link href="/ielts/speaking">{t('noticeLink')}</Link></>}</p>}
    </div>}
    <ol className="mock-parts">
      {PARTS.map((part, i) => {
        const s = state(part);
        return <li key={part} className={`mock-part ${s}`}>
          <div className="skill-head">
            <span className="skill-name">{i + 1}. {t(`parts.${part}`)}</span>
            <span className="badge">{t(`partState.${s}`)}</span>
          </div>
          {part === 'listening' && mock.listening && <Objective summary={mock.listening} href={`/ielts/listening/${mock.listening.uuid}`}/>}
          {part === 'reading' && mock.reading && <Objective summary={mock.reading} href={`/ielts/reading/${mock.reading.uuid}`}/>}
          {part === 'writing' && mock.writing && mock.writing.status !== 'started' && <p>
            {mock.writing.status !== 'submitted' ? t('writingNotSent')
              : mock.writing.summary?.status === 'pending' ? t('writingPending')
              : mock.writing.summary?.writing ? <><span className="range-value">≈ {band(mock.writing.summary.writing.low)}–{band(mock.writing.summary.writing.high)}</span>
                {' '}<span className="range-note">{t('approximate')}</span></> : t('writingPartial')}
            {' · '}<Link href={`/ielts/writing/simulation/${mock.writing.uuid}`}>{t('review')}</Link>
          </p>}
          {part === 'speaking' && mock.speaking && mock.speaking.status !== 'started' && <p>
            {sp(`status.${mock.speaking.status}`)} · {t('noBand')} · <Link href={`/ielts/speaking/${mock.speaking.uuid}`}>{t('review')}</Link>
          </p>}
        </li>;
      })}
    </ol>
    <p className="hint">{t('noOverall')}</p>
    {mock.status === 'started' && <button type="button" className="text-button" disabled={busy} onClick={() => void leave()}>{t('leave')}</button>}
  </section>;
}

function Objective({summary, href}: {summary: {status: string; correct: number | null; total: number | null; estimate: {precision: string; low: number; high: number} | null}; href: string}) {
  const t = useTranslations('Mock');
  if (summary.status !== 'submitted' || summary.correct === null || summary.total === null) return null;
  return <p>
    {t('score', {correct: summary.correct, total: summary.total})}
    {' · '}{summary.estimate ? <><span className="range-value">≈ {band(summary.estimate.low)}–{band(summary.estimate.high)}</span> <span className="range-note">{t('approximate')}</span></>
      : t('belowThreshold')}
    {' · '}<Link href={href}>{t('review')}</Link>
  </p>;
}
