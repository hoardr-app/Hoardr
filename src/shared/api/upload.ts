import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { i18n } from '@shared/i18n';
import { prepareImageForUpload } from '@shared/utils/image';
import type { components } from './generated/schema';

// Direct-to-object-storage upload via a pre-signed URL (ARCHITECTURE.md §5.1:
// large files never go through the API servers). Uses XMLHttpRequest rather
// than fetch because fetch exposes no upload-progress events.
//
// Deliberately does NOT attach the bearer token: the pre-signed URL is the
// credential, and storage providers reject unexpected Authorization headers.

export type UploadOptions = {
  uploadUrl: string;
  /** `file://` URI of the local file to send. */
  fileUri: string;
  contentType: string;
  /** Called with 0..1 as bytes are sent. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};

export class UploadError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'UploadError';
  }
}

export async function uploadToPresignedUrl({ uploadUrl, fileUri, contentType, onProgress, signal }: UploadOptions) {
  // RN's fetch can read local file:// URIs into a Blob, which XHR then streams.
  const file = await (await fetch(fileUri)).blob();

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    const onAbort = () => xhr.abort();
    signal?.addEventListener('abort', onAbort);
    const cleanup = () => signal?.removeEventListener('abort', onAbort);

    xhr.upload.onprogress = event => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(event.loaded / event.total);
      }
    };
    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1);
        resolve();
      } else {
        reject(new UploadError(i18n.t('common:upload.httpError', { status: xhr.status }), xhr.status));
      }
    };
    xhr.onerror = () => {
      cleanup();
      reject(new UploadError(i18n.t('common:upload.networkError')));
    };
    xhr.onabort = () => {
      cleanup();
      reject(new UploadError(i18n.t('common:upload.cancelled')));
    };

    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.send(file);
  });
}

export type PhotoUploadTicket = components['schemas']['PhotoUploadTicket'];
export type UploadStage = 'idle' | 'preparing' | 'uploading' | 'finishing';

/**
 * The photo pipeline shared by item photos, avatars and post photos: resize
 * on-device -> get a pre-signed URL (`requestTicket`, which must throw on
 * error) -> PUT the bytes straight to object storage. Returns the photoKey to
 * hand to the API (attach to an item, set as avatar, put in a post).
 */
export async function uploadPhoto({
  localPath,
  requestTicket,
  onStage,
  onProgress,
}: {
  localPath: string;
  requestTicket: () => Promise<PhotoUploadTicket>;
  onStage?: (stage: Exclude<UploadStage, 'idle' | 'finishing'>) => void;
  onProgress?: (fraction: number) => void;
}): Promise<string> {
  onStage?.('preparing');
  const fileUri = await prepareImageForUpload(localPath);
  const ticket = await requestTicket();
  onStage?.('uploading');
  await uploadToPresignedUrl({ uploadUrl: ticket.uploadUrl, fileUri, contentType: 'image/jpeg', onProgress });
  return ticket.photoKey;
}

/**
 * uploadPhoto() as a mutation with stage/progress state for the UI;
 * `finish(photoKey)` is the API call that uses the uploaded photo.
 * `mutate(localPath)` starts it.
 */
export function usePhotoUpload<TResult>({
  requestTicket,
  finish,
  onSuccess,
}: {
  requestTicket: () => Promise<PhotoUploadTicket>;
  finish: (photoKey: string) => Promise<TResult>;
  onSuccess?: (result: TResult) => void;
}) {
  const [stage, setStage] = useState<UploadStage>('idle');
  const [progress, setProgress] = useState(0);

  const mutation = useMutation({
    // Report a lost connection as an error the user can retry, rather than
    // pausing silently mid-upload.
    networkMode: 'always',
    mutationFn: async (localPath: string) => {
      setProgress(0);
      const photoKey = await uploadPhoto({ localPath, requestTicket, onStage: setStage, onProgress: setProgress });
      setStage('finishing');
      return finish(photoKey);
    },
    onSuccess: result => onSuccess?.(result),
    onSettled: () => setStage('idle'),
  });

  return { ...mutation, stage, progress };
}
