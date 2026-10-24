import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { PhotoCapture } from '@shared/camera/PhotoCapture';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { usePostDraft } from '../draftStore';

type Props = NativeStackScreenProps<RootStackParamList, 'PostPhotoCapture'>;

/** Takes (or picks) the post's photo into the draft; it's uploaded when the post is published. */
export function PostPhotoCaptureScreen({ navigation }: Props) {
  const { t } = useTranslation('feed');
  const setPhoto = usePostDraft(s => s.setPhoto);
  return (
    <PhotoCapture
      reason={t('composer.cameraReason')}
      onUse={path => {
        setPhoto(path);
        navigation.goBack();
      }}
      onClose={() => navigation.goBack()}
    />
  );
}
