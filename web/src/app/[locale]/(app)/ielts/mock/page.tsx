import type {Metadata} from 'next';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import {MockStart} from '../../../../../components/mock';
import {Unavailable} from '../../../../../components/unavailable';
import {requireMember} from '../../../../../server/access';
import {listeningIndex, mockIndex} from '../../../../../server/session';

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  return {title: (await getTranslations({locale, namespace: 'Mock'}))('title')};
}

/** PLAN 5.4: the full mock exam — what it takes, what stops a start, the sound check, the recent ones. */
export default async function MockPage({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params;
  setRequestLocale(locale);
  const member = await requireMember(locale, '/ielts/mock');
  if (member.unavailable) return <Unavailable locale={locale}/>;
  let index;
  try {
    index = await mockIndex();
  } catch {
    return <Unavailable locale={locale}/>;
  }
  // The sound check of Listening, before its strict recording starts.
  const sound = index.enabled && !index.open ? await listeningIndex().then(l => l.sound_check).catch(() => null) : null;
  return <MockStart index={index} soundCheck={sound ? {text: sound.text, url: sound.url} : null}/>;
}
