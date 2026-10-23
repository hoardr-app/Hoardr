import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, useCameraDevice, usePhotoOutput } from 'react-native-vision-camera';
import { Button, Card, ProgressBar, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import type { UploadStage } from '@shared/api/upload';
import { toFileUri } from '@shared/utils/image';
import { CameraPermissionGate, useIsCameraActive } from './CameraPermissionGate';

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
  upload: PhotoUploadState;
  /** After a successful upload. */
  onDone: () => void;
  onClose: () => void;
  /** 'front' for selfies (avatars). */
  position?: 'back' | 'front';
};

/**
 * Full-screen camera: take a photo, review it (retake / use), then upload it
 * with progress via `upload` (a usePhotoUpload() hook).
 */
export function PhotoCapture({ reason, upload, onDone, onClose, position = 'back' }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const insets = useSafeAreaInsets();
  const [capturedPath, setCapturedPath] = useState<string | null>(null);

  const close = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('photo.close')}
      disabled={upload.isPending}
      onPress={onClose}
      hitSlop={theme.spacing.md}
      style={{ position: 'absolute', top: insets.top + theme.spacing.md, left: theme.spacing.lg, padding: theme.spacing.sm, borderRadius: theme.radii.pill, backgroundColor: 'rgba(0,0,0,0.5)' }}>
      <Text style={{ color: '#fff', fontWeight: theme.typography.weights.bold }}>{t('actions.close')}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraPermissionGate reason={reason}>
        {capturedPath ? (
          <View style={{ flex: 1 }}>
            <Image source={{ uri: toFileUri(capturedPath) }} style={{ flex: 1 }} resizeMode="contain" accessibilityLabel={t('photo.captured')} />
            <View style={{ padding: theme.spacing.lg, paddingBottom: insets.bottom + theme.spacing.lg, gap: theme.spacing.md }}>
              {upload.isPending ? (
                <Card style={{ gap: theme.spacing.sm }} accessibilityLiveRegion="polite">
                  <Text>{upload.stage === 'idle' ? '' : t(STAGE_KEY[upload.stage])}</Text>
                  <ProgressBar progress={upload.stage === 'uploading' ? upload.progress : upload.stage === 'finishing' ? 1 : 0} accessibilityLabel={t('photo.uploadProgress')} />
                </Card>
              ) : null}
              {upload.isError ? (
                <Card accessibilityRole="alert">
                  <Text color="danger">{apiErrorMessage(upload.error)}</Text>
                </Card>
              ) : null}
              <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
                <View style={{ flex: 1 }}>
                  <Button label={t('photo.retake')} variant="secondary" disabled={upload.isPending} onPress={() => setCapturedPath(null)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label={upload.isError ? t('photo.retryUpload') : t('photo.usePhoto')}
                    loading={upload.isPending}
                    onPress={() => upload.mutate(capturedPath, { onSuccess: onDone })}
                  />
                </View>
              </View>
            </View>
          </View>
        ) : (
          <Viewfinder onCaptured={setCapturedPath} position={position} />
        )}
      </CameraPermissionGate>
      {close}
    </View>
  );
}

function Viewfinder({ onCaptured, position }: { onCaptured: (filePath: string) => void; position: 'back' | 'front' }) {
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

  if (!device) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: theme.spacing.xl }}>
        <Text style={{ color: '#fff' }}>{t('camera.noCamera')}</Text>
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
  );
}
