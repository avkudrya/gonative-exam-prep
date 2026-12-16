'use client';

import {useState} from 'react';
import {useTranslations} from 'next-intl';
import Image from 'next/image';

export function SupportImagePreviews({ticket, images}: {ticket: number; images: readonly {id: number}[]}) {
  const t = useTranslations('Support');
  return <ul className="support-image-previews" aria-label={t('imagesLabel')}>
    {images.map((file, index) => <li key={file.id}>
      <Thumbnail src={`/api/bff/support/tickets/${ticket}/images/${file.id}`}
        label={t('previewScreenshot', {number: index + 1})}/>
    </li>)}
  </ul>;
}

function Thumbnail({src, label}: {src: string; label: string}) {
  const [loaded, setLoaded] = useState(false);
  return <a className="support-image-preview" aria-label={label} href={src} target="_blank" rel="noreferrer">
    {!loaded && <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5"/>
      <path d="m15.4 15.4 4.6 4.6M7.5 10.5h6m-3-3v6"/>
    </svg>}
    <Image src={src} alt="" width={76} height={76} unoptimized data-loaded={loaded} onLoad={() => setLoaded(true)}/>
  </a>;
}
