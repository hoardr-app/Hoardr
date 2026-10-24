import React, { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, useCameraDevice, usePhotoOutput } from 'react-native-vision-camera';
import { Button, Card, ProgressBar, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import type { UploadStage } from '@shared/api/upload';
import { toFileUri } from '@shared/utils/image';
import { CameraPermissionGate, useIsCameraActive } from './CameraPermissionGate';
import { pickPhotoFromLibrary } from './gallery';

const STAGE_KEY = {
  preparing: 'photo.preparing',
  uploading: 'photo.uploading',
  finishing: 'photo.finishing',
} as const satisfies Record<Exclude<UploadStage, 'idle'>, string>;

/** What PhotoCapture needs from usePhotoUpload() — its return value fits as-is. */
export type PhotoUploadState = {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  stage: UploadStage;
  progress: number;
  mutate: (localPath: string, options?: { onSuccess?: () => void }) => void;
};

type Props = {
  /** Why we need the camera, in the user's terms. */
  reason: string;
  onClose: () => void;
  /** 'front' for selfies (avatars). */
  position?: 'back' | 'front';
} & (
  | {
      /** Upload the chosen photo here (a usePhotoUpload() hook)… */
      upload: PhotoUploadState;
      /** …and then this runs. */
      onDone: () => void;
    }
  | {
      /** Or just hand the chosen photo back (e.g. to a draft that uploads it later). */
      onUse: (localPath: string) => void;
    }
);

const pillStyle = { padding: 8, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.5)' } as const;

/**
 * Full-screen camera with a "Library" option: take or choose a photo, review
 * it (retake / use), then either upload it with progress or hand it back.
 */
export function PhotoCapture(props: Props) {
  const { reason, onClose, position = 'back' } = props;
  const upload = 'upload' in props ? props.upload : null;
  const theme = useTheme();
  const { t } = useTranslation('common');
  const insets = useSafeAreaInsets();
  const [chosenPath, setChosenPath] = useState<string | null>(null);

  const pickFromLibrary = async () => {
    try {
      const uri = await pickPhotoFromLibrary();
      if (uri) setChosenPath(uri);
    } catch (e) {
      Alert.alert(e instanceof Error ? e.message : t('photo.libraryFailed'));
    }
  };

  const use = (path: string) => {
    if ('onUse' in props) props.onUse(path);
    else props.upload.mutate(path, { onSuccess: props.onDone });
  };

  const close = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('photo.close')}
      disabled={upload?.isPending}
      onPress={onClose}
      hitSlop={theme.spacing.md}
      style={[pillStyle, { position: 'absolute', top: insets.top + theme.spacing.md, left: theme.spacing.lg }]}>
      <Text style={{ color: '#fff', fontWeight: theme.typography.weights.bold }}>{t('actions.close')}</Text>
    </Pressable>
  );

  // The preview sits outside the permission gate: a library photo needs no camera.
  if (chosenPath) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <Image source={{ uri: toFileUri(chosenPath) }} style={{ flex: 1 }} resizeMode="contain" accessibilityLabel={t('photo.captured')} />
        <View style={{ padding: theme.spacing.lg, paddingBottom: insets.bottom + theme.spacing.lg, gap: theme.spacing.md }}>
          {upload?.isPending ? (
            <Card style={{ gap: theme.spacing.sm }} accessibilityLiveRegion="polite">
              <Text>{upload.stage === 'idle' ? '' : t(STAGE_KEY[upload.stage])}</Text>
              <ProgressBar progress={upload.stage === 'uploading' ? upload.progress : upload.stage === 'finishing' ? 1 : 0} accessibilityLabel={t('photo.uploadProgress')} />
            </Card>
          ) : null}
          {upload?.isError ? (
            <Card accessibilityRole="alert">
              <Text color="danger">{apiErrorMessage(upload.error)}</Text>
            </Card>
          ) : null}
          <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
            <View style={{ flex: 1 }}>
              <Button label={t('photo.retake')} variant="secondary" disabled={upload?.isPending} onPress={() => setChosenPath(null)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label={upload?.isError ? t('photo.retryUpload') : t('photo.usePhoto')}
                loading={upload?.isPending}
                onPress={() => use(chosenPath)}
              />
            </View>
          </View>
        </View>
        {close}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraPermissionGate
        reason={reason}
        fallback={<Button label={t('photo.chooseFromLibrary')} variant="secondary" onPress={() => void pickFromLibrary()} />}>
        <Viewfinder onCaptured={setChosenPath} onPickFromLibrary={() => void pickFromLibrary()} position={position} />
      </CameraPermissionGate>
      {close}
    </View>
  );
}

type ViewfinderProps = {
  onCaptured: (filePath: string) => void;
  onPickFromLibrary: () => void;
  position: 'back' | 'front';
};

function Viewfinder({ onCaptured, onPickFromLibrary, position }: ViewfinderProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const insets = useSafeAreaInsets();
  // Fall back to whichever camera exists (e.g. emulators without a front camera).
  const preferred = useCameraDevice(position);
  const other = useCameraDevice(position === 'back' ? 'front' : 'back');
  const device = preferred ?? other;
  const isActive = useIsCameraActive();
  const photoOutput = usePhotoOutput({ qualityPrioritization: 'balanced' });
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const libraryButton = (
    <Pressable accessibilityRole="button" accessibilityLabel={t('photo.chooseFromLibrary')} onPress={onPickFromLibrary} hitSlop={theme.spacing.md} style={pillStyle}>
      <Text style={{ color: '#fff', fontWeight: theme.typography.weights.bold }}>{t('photo.library')}</Text>
    </Pressable>
  );

  if (!device) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: theme.spacing.xl, gap: theme.spacing.lg }}>
        <Text style={{ color: '#fff' }}>{t('camera.noCamera')}</Text>
        <Button label={t('photo.chooseFromLibrary')} variant="secondary" onPress={onPickFromLibrary} />
      </View>
    );
  }

  const capture = async () => {
    setCapturing(true);
    setError(null);
    try {
      const file = await photoOutput.capturePhotoToFile({}, {});
      onCaptured(file.filePath);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('photo.captureFailed'));
    } finally {
      setCapturing(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Camera style={StyleSheet.absoluteFill} device={device} isActive={isActive} outputs={[photoOutput]} onError={e => setError(e.message)} />
      <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: insets.bottom + theme.spacing.xl, gap: theme.spacing.md }}>
        {error ? (
          <Card accessibilityRole="alert">
            <Text color="danger">{error}</Text>
          </Card>
        ) : null}
        <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute', left: theme.spacing.lg }}>{libraryButton}</View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('photo.takePhoto')}
            accessibilityState={{ busy: capturing }}
            disabled={capturing}
            onPress={() => void capture()}
            style={({ pressed }) => ({
              width: 76,
              height: 76,
              borderRadius: 38,
              borderWidth: 5,
              borderColor: '#fff',
              backgroundColor: pressed || capturing ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.25)',
            })}
          />
        </View>
      </View>
    </View>
  );
}
