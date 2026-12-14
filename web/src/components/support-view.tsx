import {getFormatter, getTranslations} from 'next-intl/server';
import type {SupportState} from '../lib/support';

/* Server parts of "My requests": the state badge and dates in the interface language. */

export async function SupportStateBadge({locale, state}: {locale: string; state: SupportState}) {
  const t = await getTranslations({locale, namespace: 'Support'});
  return <span className="badge support-state" data-state={state}>{t(`states.${state}`)}</span>;
}

/** A ticket or message date; `text` wraps it in a sentence. Nothing for a date the backend did not send in ISO form. */
export async function SupportDate({locale, value, withTime = false, text = date => date}: {
  locale: string; value: string; withTime?: boolean; text?: (date: string) => string;
}) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const format = await getFormatter({locale});
  const shown = format.dateTime(date, withTime
    ? {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'}
    : {day: 'numeric', month: 'short', year: 'numeric'});
  return <time dateTime={date.toISOString()}>{text(shown)}</time>;
}
