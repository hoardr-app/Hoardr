import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, Chip, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import { uuidv4 } from '@shared/utils/id';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { REPORT_REASONS, useReport, type ReportReason } from '../api';
import { useBlockActions } from '../useBlockActions';

type Props = NativeStackScreenProps<RootStackParamList, 'Report'>;

const MAX_DETAILS = 1000;

/**
 * Report a user, item, post, comment or trade to the moderators: a reason,
 * optional details (required for "Something else"), then a confirmation that
 * also offers to block the person behind it.
 */
export function ReportScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('safety');
  const { targetType, targetId, subject, user } = route.params;
  const online = useIsOnline();
  const report = useReport();
  const { confirmBlock } = useBlockActions();
  // One id per report, so retrying after a lost response can't file it twice.
  const [id] = useState(uuidv4);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const needsDetails = reason === 'other';
  const canSend = online && reason !== null && (!needsDetails || details.trim().length > 0);

  if (report.isSuccess) {
    return (
      <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
        <View style={{ gap: theme.spacing.sm }} accessibilityLiveRegion="polite">
          <Text variant="title" accessibilityRole="header">
            {t('report.sentTitle')}
          </Text>
          <Text color="secondary">{user ? t('report.sentBody', { name: user.name }) : t('report.sentBodyNoName')}</Text>
        </View>
        {user ? (
          <Button label={t('report.alsoBlock', { name: user.name })} variant="danger" onPress={() => confirmBlock(user, () => navigation.goBack())} />
        ) : null}
        <Button label={t('report.done')} variant="secondary" onPress={() => navigation.goBack()} />
      </ScrollView>
    );
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="title" accessibilityRole="header">
          {t('report.heading')}
        </Text>
        <Text color="secondary">{t('report.reporting', { subject })}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={t('report.reasonLabel')}>
        {REPORT_REASONS.map(r => (
          <Chip key={r} label={t(`report.reasons.${r}`)} selected={reason === r} onPress={() => setReason(r)} />
        ))}
      </View>
      <TextField
        label={needsDetails ? t('report.detailsLabelRequired') : t('report.detailsLabel')}
        placeholder={t('report.detailsPlaceholder')}
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={MAX_DETAILS}
        error={needsDetails && !details.trim() ? t('report.detailsRequired') : undefined}
      />
      <Text variant="caption" color="secondary">
        {user ? t('report.privacy', { name: user.name }) : t('report.privacyNoName')}
      </Text>
      {!online ? <Text color="secondary">{t('report.offline')}</Text> : null}
      {report.isError ? (
        <Text color="danger" accessibilityRole="alert">
          {apiErrorMessage(report.error)}
        </Text>
      ) : null}
      <Button
        label={t('report.send')}
        loading={report.isPending}
        disabled={!canSend}
        onPress={() => reason && report.mutate({ id, targetType, targetId, reason, details })}
      />
    </ScrollView>
  );
}
