import type {Metadata} from 'next';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import {notFound} from 'next/navigation';
import {MockRunner} from '../../../../../../components/mock';
import {Unavailable} from '../../../../../../components/unavailable';
import {requireMember} from '../../../../../../server/access';
import {mockExam} from '../../../../../../server/session';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  return {title: (await getTranslations({locale, namespace: 'Mock'}))('title')};
}

/** One mock exam: where the learner is, the way into the current part, and the summary by part. */
export default async function MockExamPage({params, searchParams}: {params: Promise<{locale: string; uuid: string}>; searchParams: Promise<{continue?: string}>}) {
  const {locale, uuid: raw} = await params;
  setRequestLocale(locale);
  if (!uuidPattern.test(raw)) notFound();
  const uuid = raw.toLowerCase();
  const member = await requireMember(locale, `/ielts/mock/${uuid}`);
  if (member.unavailable) return <Unavailable locale={locale}/>;
  let mock;
  try {
    mock = await mockExam(uuid);
  } catch {
    return <Unavailable locale={locale}/>;
  }
  if (!mock) notFound();
  return <MockRunner key={mock.uuid} initial={mock} autoContinue={(await searchParams).continue === '1'}/>;
}
