import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { PhotoCapture } from '@shared/camera/PhotoCapture';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useConfirmReceived } from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'TradeProofCapture'>;

/**
 * "I received their items": take (or pick) a photo of what arrived; it's
 * uploaded as the trade's proof and the receipt is confirmed with it. Back on
 * the trade screen, the trade shows as confirmed (or complete).
 */
export function TradeProofCaptureScreen({ navigation, route }: Props) {
  const { t } = useTranslation('trades');
  const confirm = useConfirmReceived(route.params.tradeId);
  return <PhotoCapture reason={t('handover.cameraReason')} upload={confirm} onDone={() => navigation.goBack()} onClose={() => navigation.goBack()} />;
}
