import type {Metadata} from 'next';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import {notFound} from 'next/navigation';
import {SpeakingHome} from '../../../../../components/speaking';
import {Unavailable} from '../../../../../components/unavailable';
import {redirect} from '../../../../../i18n/navigation';
import {requireMember} from '../../../../../server/access';
import {speakingIndex} from '../../../../../server/session';

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  return {title: (await getTranslations({locale, namespace: 'Speaking'}))('title')};
}

/** P7.12: IELTS Speaking practice — continue the open attempt, or choose a test or one of its parts; the recording setting. */
export default async function SpeakingPage({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params;
  setRequestLocale(locale);
  const member = await requireMember(locale, '/ielts/speaking');
  if (member.unavailable) return <Unavailable locale={locale}/>;
  let index;
  try {
    index = await speakingIndex();
  } catch {
    return <Unavailable locale={locale}/>;
  }
  if (!index.enabled) notFound();
  if (index.open) return redirect({href: `/ielts/speaking/${index.open.uuid}`, locale});
  return <SpeakingHome index={index}/>;
}
