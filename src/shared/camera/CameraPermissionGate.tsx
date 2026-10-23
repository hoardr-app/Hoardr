import React, { useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useIsFocused } from '@react-navigation/native';
import { useCameraPermission } from 'react-native-vision-camera';
import { Button, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';

/** The camera should only run while its screen is visible and the app is in the foreground. */
export function useIsCameraActive() {
  const isFocused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setAppActive(state === 'active'));
    return () => sub.remove();
  }, []);

  return isFocused && appActive;
}

type Props = {
  /** Why we need the camera, in the user's terms. */
  reason: string;
  children: React.ReactNode;
  /** Rendered under the prompt, e.g. a manual-entry fallback. */
  fallback?: React.ReactNode;
};

export function CameraPermissionGate({ reason, children, fallback }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();

  if (hasPermission) {
    return <>{children}</>;
  }

  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: theme.spacing.xl, gap: theme.spacing.lg }}>
      <Text variant="title" style={{ color: '#fff' }}>
        {t('camera.accessNeeded')}
      </Text>
      <Text style={{ color: '#ddd' }}>{reason}</Text>
      {canRequestPermission ? (
        <Button label={t('camera.allow')} onPress={() => void requestPermission()} />
      ) : (
        <>
          <Text variant="caption" style={{ color: '#ddd' }}>
            {t('camera.deniedBody')}
          </Text>
          <Button label={t('camera.openSettings')} onPress={() => void Linking.openSettings()} />
        </>
      )}
      {fallback}
    </View>
  );
}
