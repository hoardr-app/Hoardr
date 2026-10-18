import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@shared/theme/ThemeProvider';
import { Button } from './Button';
import { Text } from './Text';

// The empty and error states every list/detail screen needs (see
// docs/FRONTEND_PLAN.md §3 "Error & empty states").

type ActionProps = { actionLabel?: string; onAction?: () => void };

export function EmptyState({ title, message, actionLabel, onAction }: { title: string; message?: string } & ActionProps) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: theme.spacing.xl, gap: theme.spacing.sm }}>
      <Text variant="title" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {message ? (
        <Text color="secondary" style={{ textAlign: 'center' }}>
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <View style={{ marginTop: theme.spacing.md }}>
          <Button label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  return (
    <View
      accessibilityRole="alert"
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: theme.spacing.xl,
        gap: theme.spacing.md,
        backgroundColor: theme.colors.background,
      }}>
      <Text variant="title">{t('errors.title')}</Text>
      <Text color="secondary" style={{ textAlign: 'center' }}>
        {message}
      </Text>
      {onRetry ? <Button label={t('actions.tryAgain')} variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}
