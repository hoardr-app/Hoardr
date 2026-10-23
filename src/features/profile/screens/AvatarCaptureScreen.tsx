import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { PhotoCapture } from '@shared/camera/PhotoCapture';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useUploadAvatar } from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'AvatarCapture'>;

export function AvatarCaptureScreen({ navigation }: Props) {
  const { t } = useTranslation('profile');
  const upload = useUploadAvatar();
  return (
    <PhotoCapture
      reason={t('edit.cameraReason')}
      upload={upload}
      position="front"
      onDone={() => navigation.goBack()}
      onClose={() => navigation.goBack()}
    />
  );
}
