import { i18n } from '@shared/i18n';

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
