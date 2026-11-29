'use client';
import {pickRecordingType} from '@gonative/exam-domain';
import {useFormatter, useTranslations} from 'next-intl';
import {useCallback, useEffect, useRef, useState} from 'react';
import {Link, useRouter} from '../i18n/navigation';
import type {SpeakingAttempt, SpeakingIndex, SpeakingItem, SpeakingSettings} from '../lib/api/schemas';
import {bff} from '../lib/bff-client';

/*
 * P7.12 (docs/phase-7/P7.12-speaking-design.md): IELTS Speaking practice without a band.
 * - Before the first attempt: the recording notice and the learner's setting (delete after the feedback, or keep 7 days).
 * - The attempt: a microphone check; the examiner asks (a voiced file), the recording starts by itself and ends with «Готово»,
 *   at the part's time limit or after a pause once the learner has spoken. «Повторить вопрос» once per question; «Показать
 *   текст» and recording again only in one-part practice. Part 2: the card, a minute to prepare with notes, up to two minutes.
 *   Each answer is uploaded as soon as it is recorded, so a lost connection loses one answer at most.
 * - The feedback is prepared in the queue; then each answer: what was heard, grammar with corrections, vocabulary, whether the
 *   question was answered, a stronger version; fluency figures by part. Pronunciation is not assessed yet. No band.
 */

/** Ours (P7.12 §3): a minute for a question's answer (Part 2's follow-ups too), two for the Part 2 talk. */
const ANSWER_MS = 60_000;
const TALK_MS = 120_000;
const PREPARE_MS = 60_000;
const SILENCE_END_MS = 3_000;
const LEVEL_SPEECH = 0.04;
const startErrors = new Set(['exams_speaking_unavailable', 'exams_speaking_quota_exhausted', 'exams_speaking_test_unknown', 'exams_speaking_notice_required',
  'exams_rate_limited', 'rate_limited', 'unauthenticated', 'offline']);
const uploadErrors = new Set(['exams_speaking_recording_invalid', 'exams_speaking_recording_too_long', 'exams_speaking_answer_final', 'exams_speaking_not_open',
  'exams_speaking_too_many_takes', 'too_large', 'offline']);
const submitErrors = new Set(['exams_monthly_ai_budget_exhausted', 'exams_speaking_no_answers', 'exams_speaking_not_open', 'exams_speaking_unavailable',
  'exams_requests_rate_limited', 'rate_limited', 'offline']);
const seconds = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

/** The month's tests, the recording notice and setting, the tests and the recent attempts. */
export function SpeakingHome({index}: {index: SpeakingIndex}) {
  const t = useTranslations('Speaking');
  const format = useFormatter();
  const router = useRouter();
  const [settings, setSettings] = useState<SpeakingSettings>(index.settings);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const exhausted = index.usage.remaining === 0;

  async function save(body: {retention?: SpeakingSettings['retention']; accept_notice?: true}) {
    const before = settings;
    if (body.retention) setSettings({...settings, retention: body.retention});
    const result = await bff<{settings: SpeakingSettings}>('speaking/settings', {method: 'PUT', body});
    if (result.ok) setSettings(result.data.settings);
    else {
      setSettings(before);
      setError('unavailable');
    }
    return result.ok;
  }

  async function start(test: string, mode: 'test' | 'part', part?: number) {
    setBusy(`${test}:${part ?? 0}`);
    setError('');
    const result = await bff<{attempt: SpeakingAttempt}>('speaking/attempts', {body: {test, mode, ...(part ? {part} : {})}});
    if (!result.ok) {
      setBusy(null);
      setError(startErrors.has(result.error) ? result.error : 'unavailable');
      return;
    }
    router.push(`/ielts/speaking/${result.data.attempt.uuid}`);
  }

  return <section className="page reading-home speaking-home">
    <h1>{t('title')}</h1>
    <p className="lead">{t('lead')}</p>
    <ul className="facts">
      <li>{t('factFormat')}</li>
      <li>{t('factFeedback')}</li>
      <li>{t('factNoBand')}</li>
      <li>{t('factPronunciation')}</li>
    </ul>
    <section className="speaking-notice" aria-labelledby="speaking-notice">
      <h2 id="speaking-notice">{t('noticeTitle')}</h2>
      <p>{t('noticeBody')}</p>
      <fieldset className="choice">
        <legend>{t('retention')}</legend>
        {settings.options.map(option => <label key={option}>
          <input type="radio" name="retention" value={option} checked={settings.retention === option}
            onChange={() => void save({retention: option})}/> {t(`retentionOptions.${option}`, {days: settings.keep_days, hours: settings.failed_hours})}
        </label>)}
      </fieldset>
      {!settings.notice_accepted && <button type="button" className="button primary" onClick={() => void save({accept_notice: true})}>{t('noticeAccept')}</button>}
    </section>
    <p className="hint" role="status">{index.usage.limit === null ? t('usageUnlimited') : t('usage', {remaining: index.usage.remaining ?? 0, limit: index.usage.limit})}</p>
    {!index.feedback_enabled && <p className="feedback" role="status">{t('feedbackOff')}</p>}
    {error && <p className="feedback error" role="alert">{t(`errors.${error}`)}</p>}
    {index.tests.length === 0 && <p>{t('noTests')}</p>}
    <ul className="reading-tests">
      {index.tests.map(test => <li key={test.uuid} className="reading-test">
        <div className="reading-test-head">
          <h2>{test.title}</h2>
          {test.status === 'review' && <span className="badge">{t('reviewBadge')}</span>}
        </div>
        <button type="button" className="button primary" disabled={busy !== null || exhausted || !settings.notice_accepted} onClick={() => void start(test.uuid, 'test')}>
          {busy === `${test.uuid}:0` ? t('starting') : t('startTest')}
        </button>
        <ol className="reading-parts">
          {([1, 2, 3] as const).map(part => <li key={part}>
            <span><strong>{t('part', {n: part})}</strong> {part === 2 ? test.card : part === 3 ? test.part3_theme : t('part1About')}</span>
            <button type="button" className="button" disabled={busy !== null || exhausted || !settings.notice_accepted} onClick={() => void start(test.uuid, 'part', part)}>
              {busy === `${test.uuid}:${part}` ? t('starting') : t('startPart')}
            </button>
          </li>)}
        </ol>
      </li>)}
    </ul>
    {index.attempts.length > 0 && <section aria-labelledby="speaking-past" className="recent">
      <h2 id="speaking-past">{t('pastTitle')}</h2>
      <ul className="attempts">
        {index.attempts.map(a => <li key={a.uuid}>
          <Link href={`/ielts/speaking/${a.uuid}`}>
            <span>{a.test.title}{a.mode === 'part' ? ` · ${t('part', {n: a.part ?? 0})}` : ''} · {a.submitted_at ? format.dateTime(new Date(a.submitted_at), {day: 'numeric', month: 'short'}) : ''}</span>
            <span>{t(`status.${a.status}`)}</span>
          </Link>
        </li>)}
      </ul>
    </section>}
    <p className="hint">{t('synthetic')}</p>
  </section>;
}

/** The microphone, the recorder and a level meter. One stream for the whole attempt. */
function useRecorder() {
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const analyser = useRef<AnalyserNode | null>(null);
  const [level, setLevel] = useState(0);
  // A ref, not state: start() right after open() must see the chosen type.
  const type = useRef<string | null>(null);

  const open = useCallback(async () => {
    if (stream.current) return true;
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return false;
    const chosen = pickRecordingType(t => MediaRecorder.isTypeSupported(t));
    if (!chosen) return false;
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}});
    } catch {
      return false;
    }
    type.current = chosen;
    const context = new AudioContext();
    const node = context.createAnalyser();
    node.fftSize = 1024;
    context.createMediaStreamSource(stream.current).connect(node);
    analyser.current = node;
    const data = new Float32Array(node.fftSize);
    const tick = () => {
      if (!analyser.current) return;
      analyser.current.getFloatTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += v * v;
      setLevel(Math.sqrt(sum / data.length));
      requestAnimationFrame(tick);
    };
    tick();
    return true;
  }, []);

  const start = useCallback(() => {
    if (!stream.current || !type.current) return;
    chunks.current = [];
    const r = new MediaRecorder(stream.current, {mimeType: type.current, audioBitsPerSecond: 32000});
    r.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data); };
    r.start(1000);
    started.current = Date.now();
    recorder.current = r;
  }, []);

  const stop = useCallback(() => new Promise<{blob: Blob; durationMs: number} | null>(resolve => {
    const r = recorder.current;
    if (!r || r.state === 'inactive') return resolve(null);
    r.onstop = () => resolve({blob: new Blob(chunks.current, {type: r.mimeType}), durationMs: Date.now() - started.current});
    r.stop();
    recorder.current = null;
  }), []);

  useEffect(() => () => {
    stream.current?.getTracks().forEach(track => track.stop());
    analyser.current = null;
  }, []);

  return {open, start, stop, level};
}

type Phase = 'check' | 'line' | 'question' | 'prepare' | 'recording' | 'uploading' | 'answered' | 'done';

/** The examiner's lines around the Part 2 talk: played inside the card's step, not in the flow (P7.12 §22). */
const TALK_LINES = new Set(['card-start', 'card-stop']);
const answerable = (i: SpeakingItem) => i.kind !== 'line';

/**
 * One attempt: a microphone check, then everything the examiner says in order: a line is played and nothing is recorded after
 * it (a line without a file is skipped); after a question the recording starts; each answer is uploaded at once.
 */
export function SpeakingRunner({attempt: initial}: {attempt: SpeakingAttempt}) {
  const t = useTranslations('Speaking');
  const router = useRouter();
  const mic = useRecorder();
  const [attempt, setAttempt] = useState(initial);
  const firstOpen = initial.items.findIndex(i => answerable(i) && !i.answer);
  const [at, setAt] = useState(firstOpen === -1 ? initial.items.length : firstOpen);
  const [phase, setPhase] = useState<Phase>('check');
  const [elapsed, setElapsed] = useState(0);
  const [repeats, setRepeats] = useState(0);
  const [textShown, setTextShown] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [checkUrl, setCheckUrl] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const spoke = useRef(false);
  const quietSince = useRef<number | null>(null);
  const phaseStarted = useRef(0);
  const item: SpeakingItem | undefined = attempt.items[at];
  const limit = item?.kind === 'card' ? TALK_MS : ANSWER_MS;

  const lineAudio = useCallback((key: string) => attempt.items.find(i => i.kind === 'line' && i.key === key)?.audio ?? null, [attempt.items]);

  const finish = useCallback(async () => {
    const recorded = await mic.stop();
    if (!recorded || !item) return;
    const thanks = item.kind === 'card' ? lineAudio('card-stop') : null;
    if (thanks && audio.current) {
      audio.current.onended = null;
      audio.current.src = thanks;
      void audio.current.play().catch(() => undefined);
    }
    setPhase('uploading');
    const form = new FormData();
    form.append('recording', recorded.blob, recorded.blob.type.includes('mp4') ? 'answer.m4a' : 'answer.webm');
    form.append('duration_ms', String(Math.min(recorded.durationMs, limit + 5000)));
    form.append('repeats', String(repeats));
    form.append('text_shown', textShown ? '1' : '0');
    let result: {ok: boolean; status: number; error?: string; data?: {attempt: SpeakingAttempt}} = {ok: false, status: 0, error: 'offline'};
    for (let tries = 0; tries < 3 && !result.ok; tries++) {
      try {
        const response = await fetch(`/api/bff/speaking/attempts/${attempt.uuid}/answers/${item.key}`, {method: 'POST', body: form, cache: 'no-store'});
        const data = await response.json().catch(() => ({})) as {attempt?: SpeakingAttempt; error?: string};
        result = response.ok ? {ok: true, status: response.status, data: data as {attempt: SpeakingAttempt}} : {ok: false, status: response.status, error: data.error ?? 'unavailable'};
        if (!response.ok && response.status !== 0 && response.status < 500) break;
      } catch {
        result = {ok: false, status: 0, error: 'offline'};
      }
      if (!result.ok) await new Promise(r => setTimeout(r, 1500 * (tries + 1)));
    }
    if (!result.ok) {
      setError(uploadErrors.has(result.error ?? '') ? result.error! : 'unavailable');
      setPhase('answered');
      return;
    }
    setAttempt(result.data!.attempt);
    setPhase('answered');
  }, [mic, item, limit, repeats, textShown, attempt.uuid, lineAudio]);

  const record = useCallback(() => {
    setError('');
    spoke.current = false;
    quietSince.current = null;
    setElapsed(0);
    phaseStarted.current = Date.now();
    mic.start();
    setPhase('recording');
  }, [mic]);

  /** After the preparation minute the examiner says the talk may start; the recording starts when the line ends. */
  const startTalk = useCallback(() => {
    const line = lineAudio('card-start');
    if (!line || !audio.current) return record();
    setPhase('line');
    audio.current.src = line;
    audio.current.onended = () => record();
    void audio.current.play().catch(() => record());
  }, [lineAudio, record]);

  // askAt goes on by itself when a line ends; the ref holds the latest askAt for that callback.
  const goOn = useRef<(i: number) => void>(() => undefined);

  /**
   * The examiner goes on from item i: a line is played, then the next item; a question is asked and the recording starts when
   * it ends; Part 2's card opens its preparation minute. Lines without a file and the talk's own lines are passed over.
   */
  const askAt = useCallback((i: number) => {
    let j = i;
    while (attempt.items[j]?.kind === 'line' && (!attempt.items[j].audio || TALK_LINES.has(attempt.items[j].key))) j++;
    const next = attempt.items[j];
    setAt(j);
    if (!next) return setPhase('done');
    if (next.kind === 'line') {
      setPhase('line');
      if (audio.current) {
        audio.current.src = next.audio!;
        audio.current.onended = () => goOn.current(j + 1);
        void audio.current.play().catch(() => goOn.current(j + 1));
      }
      return;
    }
    if (next.kind === 'card') {
      setElapsed(0);
      phaseStarted.current = Date.now();
      setPhase('prepare');
      return;
    }
    setPhase('question');
    if (next.audio && audio.current) {
      audio.current.src = next.audio;
      audio.current.onended = () => record();
      void audio.current.play().catch(() => setPhase('question'));
    }
  }, [attempt.items, record]);

  // The latest values for the timer, which depends on the phase only (the level changes every frame).
  const latest = useRef({finish, record, startTalk, limit, kind: item?.kind, level: mic.level});
  useEffect(() => {
    latest.current = {finish, record, startTalk, limit, kind: item?.kind, level: mic.level};
    goOn.current = askAt;
  });

  // Timers: the answer's limit, the end after a pause once the learner has spoken; Part 2's preparation minute.
  useEffect(() => {
    if (phase !== 'recording' && phase !== 'prepare') return;
    const timer = setInterval(() => {
      const now = latest.current;
      const ms = Date.now() - phaseStarted.current;
      setElapsed(ms);
      if (phase === 'prepare' && ms >= PREPARE_MS) now.startTalk();
      if (phase === 'recording') {
        if (ms >= now.limit) void now.finish();
        if (now.kind === 'question') {
          if (now.level > LEVEL_SPEECH) { spoke.current = true; quietSince.current = null; }
          else if (spoke.current) {
            quietSince.current ??= Date.now();
            if (Date.now() - quietSince.current >= SILENCE_END_MS) void now.finish();
          }
        }
      }
    }, 200);
    return () => clearInterval(timer);
  }, [phase]);

  async function check() {
    setError('');
    if (!(await mic.open())) {
      setError('microphone');
      return;
    }
    mic.start();
    await new Promise(r => setTimeout(r, 3500));
    const sample = await mic.stop();
    if (sample) setCheckUrl(URL.createObjectURL(sample.blob));
  }

  function next() {
    setRepeats(0);
    setTextShown(false);
    setNotes('');
    setError('');
    askAt(at + 1);
  }

  async function repeat() {
    if (repeats >= attempt.repeats_per_question || !item?.audio) return;
    await mic.stop();
    setRepeats(r => r + 1);
    askAt(at);
  }

  async function submit() {
    setError('');
    const result = await bff<{attempt: SpeakingAttempt}>(`speaking/attempts/${attempt.uuid}/submit`, {method: 'POST', body: {}});
    if (!result.ok) {
      setError(submitErrors.has(result.error) ? result.error : 'unavailable');
      return;
    }
    // PLAN 5.4: in a mock exam, back to its summary.
    if (attempt.mock) router.push(`/ielts/mock/${attempt.mock}`);
    else router.refresh();
  }

  async function abandon() {
    await bff(`speaking/attempts/${attempt.uuid}/abandon`, {method: 'POST', body: {}});
    router.push('/ielts/speaking');
  }

  const header = item ? t('part', {n: item.part}) : '';
  const questions = attempt.items.filter(answerable);
  const asked = Math.max(1, attempt.items.slice(0, at + 1).filter(answerable).length);
  const more = attempt.items.slice(at + 1).some(answerable);
  return <section className="page speaking-runner">
    <audio ref={audio} preload="auto" hidden/>
    <h1>{attempt.test.title}{attempt.mode === 'part' ? ` · ${t('part', {n: attempt.part ?? 0})}` : ''}</h1>
    {phase === 'check' && <section className="speaking-check">
      <h2>{t('micTitle')}</h2>
      <p>{t('micBody')}</p>
      <button type="button" className="button" onClick={() => void check()}>{t('micTest')}</button>
      <div className="speaking-level" aria-hidden="true"><span style={{width: `${Math.min(100, mic.level * 400)}%`}}/></div>
      {checkUrl && <><audio controls src={checkUrl}/><button type="button" className="button primary" onClick={() => askAt(at)}>{t('micOk')}</button></>}
    </section>}
    {phase !== 'check' && phase !== 'done' && item && <section className="speaking-item" aria-live="polite">
      <p className="muted">{header} · {t('progress', {n: asked, total: questions.length})}</p>
      {item.kind === 'line' && <p className="speaking-line" role="status">{item.text ?? t('examinerSpeaking')}</p>}
      {item.kind === 'card' && <div className="speaking-card">
        <p><strong>{item.text}</strong></p>
        <p>{t('youShouldSay')}</p>
        <ul>{item.card?.points.map(p => <li key={p}>{p}</li>)}</ul>
        {phase === 'prepare' && <>
          <label>{t('notes')}<textarea value={notes} onChange={e => setNotes(e.target.value)} rows={5}/></label>
          <p role="timer">{t('prepareLeft', {time: seconds(Math.max(0, PREPARE_MS - elapsed))})}</p>
          <button type="button" className="button primary" onClick={startTalk}>{t('startSpeaking')}</button>
        </>}
      </div>}
      {item.kind === 'question' && <>
        {item.text && (textShown || !item.audio) && <p className="speaking-question">{item.text}</p>}
        {!item.audio && phase === 'question' && <button type="button" className="button primary" onClick={record}>{t('startAnswer')}</button>}
        {item.audio && <div className="speaking-tools">
          <button type="button" className="button" disabled={repeats >= attempt.repeats_per_question || phase === 'uploading' || phase === 'answered'} onClick={() => void repeat()}>{t('repeat')}</button>
          {attempt.can_show_text && item.text && !textShown && <button type="button" className="button" onClick={() => setTextShown(true)}>{t('showText')}</button>}
        </div>}
      </>}
      {phase === 'recording' && <div className="speaking-recording">
        <p role="timer"><span className="recording-dot" aria-hidden="true"/> {t('recording')} · {seconds(elapsed)} / {seconds(limit)}</p>
        <div className="speaking-level" aria-hidden="true"><span style={{width: `${Math.min(100, mic.level * 400)}%`}}/></div>
        <button type="button" className="button primary" onClick={() => void finish()}>{t('done')}</button>
      </div>}
      {phase === 'uploading' && <p role="status">{t('saving')}</p>}
      {phase === 'answered' && <div className="speaking-answered">
        {!error && <p role="status">{t('saved')}</p>}
        {attempt.can_rerecord && <button type="button" className="button" onClick={() => (item.kind === 'card' ? record() : askAt(at))}>{t('rerecord')}</button>}
        <button type="button" className="button primary" onClick={next}>{more ? t('next') : t('toSubmit')}</button>
      </div>}
    </section>}
    {phase === 'done' && <section className="speaking-done">
      <p>{t('allAnswered', {n: questions.filter(i => i.answer).length, total: questions.length})}</p>
      <button type="button" className="button primary" onClick={() => void submit()}>{t('submit')}</button>
    </section>}
    {error && <p className="feedback error" role="alert">{t(`errors.${error}`)}</p>}
    <p className="hint">{t('pronunciationNote')}</p>
    <button type="button" className="button link" onClick={() => void abandon()}>{t('abandon')}</button>
  </section>;
}

/** After the submit: waiting for the feedback, a failure (with a retry while the recordings are kept), or the feedback. */
export function SpeakingReview({attempt}: {attempt: SpeakingAttempt}) {
  const t = useTranslations('Speaking');
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const waiting = attempt.status === 'queued' || attempt.status === 'running';

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [waiting, router]);

  async function act(path: 'retry' | 'recordings') {
    setBusy(true);
    setError('');
    const result = await bff(`speaking/attempts/${attempt.uuid}/${path}`, path === 'recordings' ? {method: 'DELETE'} : {method: 'POST', body: {}});
    setBusy(false);
    if (!result.ok) setError(submitErrors.has(result.error) ? result.error : 'unavailable');
    else router.refresh();
  }

  if (waiting) return <section className="page speaking-review" aria-busy="true"><h1>{attempt.test.title}</h1><p role="status">{t('preparing')}</p></section>;
  const hasRecordings = attempt.items.some(i => i.answer?.recording);
  return <section className="page speaking-review">
    <h1>{attempt.test.title}{attempt.mode === 'part' ? ` · ${t('part', {n: attempt.part ?? 0})}` : ''}</h1>
    {attempt.status === 'failed' && <div className="feedback error" role="alert">
      <p>{t(`failed.${attempt.error === 'feedback_off' ? 'off' : 'other'}`)}</p>
      {!attempt.recordings_deleted && <button type="button" className="button" disabled={busy} onClick={() => void act('retry')}>{t('retry')}</button>}
    </div>}
    {attempt.fluency && <section className="speaking-fluency" aria-labelledby="speaking-fluency">
      <h2 id="speaking-fluency">{t('fluencyTitle')}</h2>
      <ul>{Object.entries(attempt.fluency).map(([part, f]) => <li key={part}>
        <strong>{t('part', {n: Number(part)})}</strong>: {f.wordsPerMinute === null ? t('fluencyShort') : t('fluencyLine', {wpm: f.wordsPerMinute, pauses: f.longPauses, average: seconds(f.averageAnswerMs)})}
        {part === '2' && <> · {t('monologue', {time: seconds(f.speakingMs)})}</>}
      </li>)}</ul>
      <p className="hint">{t('pronunciationNote')}</p>
    </section>}
    <ol className="speaking-answers">
      {attempt.items.filter(answerable).map(item => <li key={item.key}>
        <p className="muted">{t('part', {n: item.part})}</p>
        <p><strong>{item.text}</strong></p>
        {item.answer?.recording && <audio controls preload="none" src={item.answer.recording}/>}
        {item.answer === null && <p className="muted">{t('noAnswer')}</p>}
        {item.answer?.transcript !== null && item.answer?.transcript !== undefined && <blockquote className="speaking-transcript">{item.answer.transcript || t('silence')}</blockquote>}
        {item.feedback && 'grammar' in item.feedback && <div className="speaking-feedback">
          {item.feedback.grammar.length > 0 ? <section><h3>{t('grammar')}</h3><ul>{item.feedback.grammar.map((g, i) => <li key={i}>
            <span className="quote-wrong">{g.quote}</span> → <span className="quote-right">{g.correction}</span><br/><span className="muted">{g.explanation}</span>
          </li>)}</ul></section> : <p>{t('grammarNone')}</p>}
          {item.feedback.vocabulary.length > 0 && <section><h3>{t('vocabulary')}</h3><ul>{item.feedback.vocabulary.map((v, i) => <li key={i}>
            {v.kind === 'improve' ? <><span>{v.quote}</span> → <span className="quote-right">{v.suggestion}</span></> : <span className="quote-right">{v.quote}</span>}<br/><span className="muted">{v.note}</span>
          </li>)}</ul></section>}
          <section><h3>{t('answerTitle')}</h3><p>{item.feedback.answer.comment}</p></section>
          <section><h3>{t('stronger')}</h3><p className="speaking-stronger">{item.feedback.stronger}</p></section>
        </div>}
      </li>)}
    </ol>
    {hasRecordings && <button type="button" className="button" disabled={busy} onClick={() => void act('recordings')}>{t('deleteRecordings')}</button>}
    {error && <p className="feedback error" role="alert">{t(`errors.${error}`)}</p>}
    <p className="hint">{t('noBandNote')}</p>
    <Link href="/ielts/speaking">{t('back')}</Link>
  </section>;
}
