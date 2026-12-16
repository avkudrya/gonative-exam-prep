'use client';

import {useTranslations} from 'next-intl';
import {useId, useRef, useState, type ChangeEvent} from 'react';
import {supportImageBytes, supportImageCount} from '../lib/support-media';
import {prepareSupportPhoto, supportPhotoAccept} from '../lib/support-photo';

export function SupportScreenshotField({files, onChange, busy, onPreparing}: {
  files: readonly File[];
  onChange: (files: File[]) => void;
  busy: boolean;
  onPreparing: (value: boolean) => void;
}) {
  const t = useTranslations('Support');
  const id = useId();
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<'imageLimit' | 'imageError'>();
  const processing = useRef(false);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!incoming.length || processing.current) return;
    if (files.length + incoming.length > supportImageCount) {
      setError('imageLimit');
      return;
    }

    processing.current = true;
    setPreparing(true);
    onPreparing(true);
    setError(undefined);
    try {
      const selected: File[] = [];
      for (const file of incoming) selected.push(await prepareSupportPhoto(file));
      const next = [...files, ...selected];
      if (next.reduce((total, file) => total + file.size, 0) > supportImageBytes) {
        setError('imageLimit');
        return;
      }
      onChange(next);
    } catch {
      setError('imageError');
    } finally {
      processing.current = false;
      setPreparing(false);
      onPreparing(false);
    }
  }

  return <div className="support-screenshot-field">
    <label htmlFor={id}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 13.5v-6a4 4 0 0 1 8 0v9a5.5 5.5 0 0 1-11 0v-9a7 7 0 0 1 14 0v9M11 13.5v3a1 1 0 0 0 2 0v-9"/>
      </svg>
      {t('attachImages')}
    </label>
    <input id={id} type="file" accept={supportPhotoAccept} multiple onChange={choose}
      aria-describedby={`${id}-limit`} disabled={busy || preparing || files.length >= supportImageCount}/>
    {preparing && <p className="hint" role="status">{t('imagePreparing')}</p>}
    <p id={`${id}-limit`} className="hint">{t('imageLimit')}</p>
    {files.length > 0 && <ul aria-label={t('imagesLabel')}>
      {files.map((file, index) => <li key={`${index}:${file.name}`}>
        <span>{file.name}</span>
        <button className="button" type="button" disabled={busy || preparing}
          aria-label={t('removeImage', {name: file.name})}
          onClick={() => {setError(undefined); onChange(files.filter((_, position) => position !== index));}}>
          {t('remove')}
        </button>
      </li>)}
    </ul>}
    {error && <p className="feedback error" role="alert">{t(error)}</p>}
  </div>;
}
