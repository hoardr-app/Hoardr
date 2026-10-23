import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { PhotoCapture } from '@shared/camera/PhotoCapture';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useUploadItemPhoto } from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'PhotoCapture'>;

export function PhotoCaptureScreen({ navigation, route }: Props) {
  const { t } = useTranslation('items');
  const upload = useUploadItemPhoto(route.params.itemId);
  return <PhotoCapture reason={t('photo.reason')} upload={upload} onDone={() => navigation.goBack()} onClose={() => navigation.goBack()} />;
}
