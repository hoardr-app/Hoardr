import ImageResizer from '@bam.tech/react-native-image-resizer';

// Client-side downscale before upload (ARCHITECTURE.md §5.1): camera output is
// often 8-12MP / several MB, which is slow and expensive on mobile data, and
// more than any screen in the app will ever display.
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 80;

export function toFileUri(pathOrUri: string): string {
  return pathOrUri.includes('://') ? pathOrUri : `file://${pathOrUri}`;
}

/** Returns a `file://` URI to a resized JPEG copy of the image. */
export async function prepareImageForUpload(pathOrUri: string): Promise<string> {
  const resized = await ImageResizer.createResizedImage(
    toFileUri(pathOrUri),
    MAX_DIMENSION,
    MAX_DIMENSION,
    'JPEG',
    JPEG_QUALITY,
    0,
    undefined,
    false, // strip EXIF — it can contain the GPS location of the user's home
    { mode: 'contain', onlyScaleDown: true },
  );
  return toFileUri(resized.uri);
}
