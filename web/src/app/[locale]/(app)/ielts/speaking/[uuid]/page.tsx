import type {Metadata} from 'next';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import {notFound} from 'next/navigation';
import {SpeakingReview, SpeakingRunner} from '../../../../../../components/speaking';
import {Unavailable} from '../../../../../../components/unavailable';
import {redirect} from '../../../../../../i18n/navigation';
import {requireMember} from '../../../../../../server/access';
import {speakingAttempt} from '../../../../../../server/session';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  return {title: (await getTranslations({locale, namespace: 'Speaking'}))('title')};
}

/** One Speaking attempt: answering, then waiting for the feedback, then the feedback. */
export default async function SpeakingAttemptPage({params}: {params: Promise<{locale: string; uuid: string}>}) {
  const {locale, uuid: raw} = await params;
  setRequestLocale(locale);
  if (!uuidPattern.test(raw)) notFound();
  const uuid = raw.toLowerCase();
  const member = await requireMember(locale, `/ielts/speaking/${uuid}`);
  if (member.unavailable) return <Unavailable locale={locale}/>;
  let attempt;
  try {
    attempt = await speakingAttempt(uuid);
  } catch {
    return <Unavailable locale={locale}/>;
  }
  if (!attempt) notFound();
  if (attempt.status === 'abandoned') return redirect({href: '/ielts/speaking', locale});
  if (attempt.status === 'started') return <SpeakingRunner key={attempt.uuid} attempt={attempt}/>;
  return <SpeakingReview attempt={attempt}/>;
}
