import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, ErrorState, Skeleton, StarRatingInput, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useRateTrade, useTrade } from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'RateTrade'>;

const MAX_COMMENT = 500;

/** Rate the partner of a completed trade: 1-5 stars and an optional comment. Once, for good. */
export function RateTradeScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const { tradeId } = route.params;
  const online = useIsOnline();
  const trade = useTrade(tradeId);
  const rate = useRateTrade(tradeId);
  const [score, setScore] = useState<number | null>(null);
  const [comment, setComment] = useState('');

  if (trade.isError && !trade.data) {
    return <ErrorState message={apiErrorMessage(trade.error)} onRetry={() => void trade.refetch()} />;
  }
  if (!trade.data) {
    return (
      <View style={{ padding: theme.spacing.lg }} accessibilityLabel={t('detail.loading')}>
        <Skeleton height={44} />
      </View>
    );
  }
  const name = trade.data.partner.displayName;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="title" accessibilityRole="header">
          {t('rate.heading', { name })}
        </Text>
        <Text color="secondary">{t('rate.hint', { name })}</Text>
      </View>
      <View style={{ alignItems: 'center' }}>
        <StarRatingInput value={score} onChange={setScore} label={t('rate.label', { name })} disabled={rate.isPending} />
      </View>
      <TextField
        label={t('rate.commentLabel')}
        placeholder={t('rate.commentPlaceholder')}
        value={comment}
        onChangeText={setComment}
        multiline
        maxLength={MAX_COMMENT}
      />
      {!online ? <Text color="secondary">{t('rate.offline')}</Text> : null}
      {rate.isError ? (
        <Text color="danger" accessibilityRole="alert">
          {apiErrorMessage(rate.error)}
        </Text>
      ) : null}
      {score === null ? (
        <Text variant="caption" color="secondary">
          {t('rate.pickStars')}
        </Text>
      ) : null}
      <Button
        label={t('rate.submit')}
        loading={rate.isPending}
        disabled={score === null || !online}
        onPress={() => score !== null && rate.mutate({ score, comment }, { onSuccess: () => navigation.goBack() })}
      />
    </ScrollView>
  );
}
