'use client';

import {useTranslations} from 'next-intl';
import {useId, useRef, useState} from 'react';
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
  const [dragging, setDragging] = useState(false);
  const disabled = busy || preparing || files.length >= supportImageCount;

  async function addFiles(incoming: File[]) {
    if (!incoming.length || busy || processing.current) return;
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
    <label className="support-screenshot-dropzone" data-dragging={dragging && !disabled} data-disabled={disabled}
      onDragOver={event => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => {
        const incoming = Array.from(event.dataTransfer.files);
        if (incoming.length || event.dataTransfer.types.includes('Files')) event.preventDefault();
        setDragging(false);
        void addFiles(incoming);
      }}>
      <span className="support-screenshot-label">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 13.5v-6a4 4 0 0 1 8 0v9a5.5 5.5 0 0 1-11 0v-9a7 7 0 0 1 14 0v9M11 13.5v3a1 1 0 0 0 2 0v-9"/>
        </svg>
        {t('attachImages')}
      </span>
      <span className="support-screenshot-drop-hint">{t('dropImages')}</span>
      <input type="file" aria-label={t('attachImages')} accept={supportPhotoAccept} multiple
        aria-describedby={`${id}-limit`} disabled={disabled} onChange={event => {
          const incoming = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          void addFiles(incoming);
        }}/>
    </label>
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
