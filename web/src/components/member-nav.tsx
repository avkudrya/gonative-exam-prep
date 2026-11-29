'use client';
import {useTranslations} from 'next-intl';
import {Link, usePathname} from '../i18n/navigation';

const items = [
  {href: '/ielts/writing', key: 'writing', match: (p: string) => p.startsWith('/ielts/writing')},
  {href: '/ielts/reading', key: 'reading', match: (p: string) => p.startsWith('/ielts/reading')},
  {href: '/ielts/listening', key: 'listening', match: (p: string) => p.startsWith('/ielts/listening')},
  {href: '/ielts/speaking', key: 'speaking', match: (p: string) => p.startsWith('/ielts/speaking')},
  {href: '/ielts/mock', key: 'mock', match: (p: string) => p.startsWith('/ielts/mock')},
  {href: '/ielts/progress', key: 'progress', match: (p: string) => p.startsWith('/ielts/progress')},
  {href: '/ielts/results', key: 'results', match: (p: string) => p.startsWith('/ielts/results')},
] as const;

export function MemberNav({reading = false, listening = false, speaking = false, mock = false}: {reading?: boolean; listening?: boolean; speaking?: boolean; mock?: boolean}) {
  const t = useTranslations('Shell');
  const pathname = usePathname();
  return <nav className="member-nav" aria-label={t('sections')}>
    {items.filter(item => (reading || item.key !== 'reading') && (listening || item.key !== 'listening') && (speaking || item.key !== 'speaking') && (mock || item.key !== 'mock')).map(item => <Link key={item.key} href={item.href} aria-current={item.match(pathname) ? 'page' : undefined}>{t(`nav.${item.key}`)}</Link>)}
  </nav>;
}
