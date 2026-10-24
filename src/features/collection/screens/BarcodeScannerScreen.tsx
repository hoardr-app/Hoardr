import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, useCameraDevice } from 'react-native-vision-camera';
import { useBarcodeScannerOutput, type Barcode, type TargetBarcodeFormat } from 'react-native-vision-camera-barcode-scanner';
import { Button, Card, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { onlineManager } from '@tanstack/react-query';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useScanBarcode } from '../api';
import { CameraPermissionGate, useIsCameraActive } from '@shared/camera/CameraPermissionGate';

type Props = NativeStackScreenProps<RootStackParamList, 'BarcodeScanner'>;

// Retail product codes only — QR codes etc. never identify a catalog item.
// Module-level so the scanner output (memoised on this array) isn't rebuilt.
const PRODUCT_BARCODE_FORMATS: TargetBarcodeFormat[] = ['ean-13', 'ean-8', 'upc-a', 'upc-e'];

export function BarcodeScannerScreen({ navigation, route }: Props) {
  // Either scanning a new item into a collection, or what the user wants (wishlist).
  const collectionId = 'collectionId' in route.params ? route.params.collectionId : null;
  const theme = useTheme();
  const { t } = useTranslation(['items', 'common', 'wishlist']);
  const [offlineWant, setOfflineWant] = useState(false);
  const insets = useSafeAreaInsets();
  const scan = useScanBarcode();
  const [manualCode, setManualCode] = useState('');
  // Guards against the scanner firing again (it reports every frame) while
  // the first lookup is in flight.
  const lookupStarted = useRef(false);

  const lookUp = useCallback(
    (barcode: string) => {
      if (lookupStarted.current) return;
      if (!collectionId) {
        // A want can't be added offline anyway (wishlist writes are online-only).
        if (!onlineManager.isOnline()) {
          setOfflineWant(true);
          return;
        }
        lookupStarted.current = true;
        scan.mutate(barcode, {
          // Back to the form that opened the scanner, with what was found.
          onSuccess: match => navigation.popTo('WantForm', { prefill: match ? { catalogItem: match } : { unknownBarcode: barcode } }),
          onError: () => {
            lookupStarted.current = false;
          },
        });
        return;
      }
      lookupStarted.current = true;
      // The catalog lives on the server. Offline, keep the barcode and let the
      // user fill in the details — the item itself saves fine offline.
      if (!onlineManager.isOnline()) {
        navigation.replace('ItemForm', { collectionId, prefill: { barcode, lookupSkipped: true } });
        return;
      }
      scan.mutate(barcode, {
        onSuccess: match =>
          navigation.replace('ItemForm', {
            collectionId,
            prefill: match
              ? { title: match.name, catalogItemId: match.id, estimatedValue: match.estimatedValue ?? null, barcode }
              : { barcode },
          }),
        onError: () => {
          lookupStarted.current = false;
        },
      });
    },
    [navigation, scan, collectionId],
  );

  const onBarcodeScanned = useCallback(
    (barcodes: Barcode[]) => {
      const code = barcodes.find(b => b.rawValue)?.rawValue;
      if (code) lookUp(code);
    },
    [lookUp],
  );

  const manualEntry = (
    <Card style={{ gap: theme.spacing.sm }}>
      <TextField
        label={t('scanner.manualLabel')}
        keyboardType="number-pad"
        value={manualCode}
        onChangeText={setManualCode}
        onSubmitEditing={() => manualCode.trim() && lookUp(manualCode.trim())}
        returnKeyType="search"
      />
      <Button label={t('scanner.lookUp')} variant="secondary" disabled={!manualCode.trim() || scan.isPending} onPress={() => lookUp(manualCode.trim())} />
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraPermissionGate reason={t('scanner.reason')} fallback={manualEntry}>
        <ScannerCamera onBarcodeScanned={onBarcodeScanned} paused={scan.isPending} />
        <View style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', padding: theme.spacing.lg, paddingBottom: insets.bottom + theme.spacing.lg, gap: theme.spacing.md }]} pointerEvents="box-none">
          {scan.isPending ? (
            <Card style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' }} accessibilityLiveRegion="polite">
              <ActivityIndicator />
              <Text>{t('scanner.lookingUp', { barcode: scan.variables })}</Text>
            </Card>
          ) : null}
          {scan.isError ? (
            <Card accessibilityRole="alert">
              <Text color="danger">{apiErrorMessage(scan.error)}</Text>
            </Card>
          ) : null}
          {offlineWant ? (
            <Card accessibilityRole="alert">
              <Text color="danger">{t('wishlist:form.scanOffline')}</Text>
            </Card>
          ) : null}
          {manualEntry}
        </View>
      </CameraPermissionGate>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('scanner.close')}
        onPress={() => navigation.goBack()}
        hitSlop={theme.spacing.md}
        style={{ position: 'absolute', top: insets.top + theme.spacing.md, left: theme.spacing.lg, padding: theme.spacing.sm, borderRadius: theme.radii.pill, backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <Text style={{ color: '#fff', fontWeight: theme.typography.weights.bold }}>{t('common:actions.close')}</Text>
      </Pressable>
    </View>
  );
}

function ScannerCamera({ onBarcodeScanned, paused }: { onBarcodeScanned: (barcodes: Barcode[]) => void; paused: boolean }) {
  const theme = useTheme();
  const { t } = useTranslation(['items', 'common']);
  const insets = useSafeAreaInsets();
  const device = useCameraDevice('back');
  const isActive = useIsCameraActive() && !paused;
  const [cameraError, setCameraError] = useState<string | null>(null);

  const scannerOutput = useBarcodeScannerOutput({
    barcodeFormats: PRODUCT_BARCODE_FORMATS,
    onBarcodeScanned,
    onError: error => setCameraError(error.message),
  });

  if (!device) {
    return (
      <View style={{ paddingTop: insets.top + theme.spacing.xxxl * 1.5, paddingHorizontal: theme.spacing.lg }}>
        <Text style={{ color: '#fff' }}>{t('scanner.noCamera')}</Text>
      </View>
    );
  }

  return (
    <>
      <Camera style={StyleSheet.absoluteFill} device={device} isActive={isActive} outputs={[scannerOutput]} onError={e => setCameraError(e.message)} />
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', paddingTop: insets.top + theme.spacing.xxxl * 2 }]} pointerEvents="none">
        <View style={{ width: '80%', aspectRatio: 2, borderWidth: 2, borderColor: '#fff', borderRadius: theme.radii.lg }} />
        <Text style={{ color: '#fff', marginTop: theme.spacing.md }}>{cameraError ?? t('scanner.aim')}</Text>
      </View>
    </>
  );
}
