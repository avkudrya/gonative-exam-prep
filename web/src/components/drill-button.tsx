'use client';
import {useTranslations} from 'next-intl';
import {useRef, useState} from 'react';
import {useRouter} from '../i18n/navigation';
import {bff} from '../lib/bff-client';

/**
 * PLAN 5.2: a drill of one question type from the published tests. The backend picks one section (Reading) or part (Listening)
 * with groups of the type and returns the new attempt, or the open one when there is one; the page then opens it.
 */
export function DrillButton({skill, type, label, className = 'button'}: {skill: 'reading' | 'listening'; type: string; label?: string; className?: string}) {
  const t = useTranslations('Drills');
  const router = useRouter();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function start() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    const result = await bff<{attempt: {uuid: string}}>(`${skill}/drills`, {body: {type}});
    if (!result.ok) {
      pending.current = false;
      setBusy(false);
      setError(result.error === 'exams_drill_none' ? t('errors.none')
        : result.error === `exams_${skill}_unavailable` ? t('errors.off') : t('errors.generic'));
      return;
    }
    router.push(`/ielts/${skill}/${result.data.attempt.uuid}`);
  }

  return <span className="drill-start">
    <button type="button" className={className} onClick={() => void start()} disabled={busy} aria-busy={busy}>{busy ? t('starting') : label ?? t('start')}</button>
    {error && <span className="feedback error" role="alert">{error}</span>}
  </span>;
}
