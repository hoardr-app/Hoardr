import { launchImageLibrary } from 'react-native-image-picker';
import { i18n } from '@shared/i18n';

/**
 * Lets the user choose one photo from their library (the system photo picker
 * on Android 13+ / iOS 14+, so no storage permission is needed). Resolves to
 * the image's URI, or null if they cancelled. The upload pipeline resizes and
 * strips EXIF from it like a camera photo (shared/utils/image.ts).
 */
export async function pickPhotoFromLibrary(): Promise<string | null> {
  const result = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
  if (result.didCancel) return null;
  if (result.errorCode) {
    throw new Error(result.errorMessage || i18n.t('common:photo.libraryFailed'));
  }
  return result.assets?.[0]?.uri ?? null;
}
