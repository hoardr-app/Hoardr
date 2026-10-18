import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useOAuthSignIn } from '../api';

export function SocialSignInButtons() {
  const theme = useTheme();
  const { t } = useTranslation('auth');
  const oauth = useOAuthSignIn();

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <View style={{ flex: 1, height: 1, backgroundColor: theme.colors.border }} />
        <Text variant="caption" color="secondary">
          {t('social.or')}
        </Text>
        <View style={{ flex: 1, height: 1, backgroundColor: theme.colors.border }} />
      </View>

      <Button label={t('social.google')} variant="secondary" loading={oauth.isPending} onPress={() => oauth.mutate('google')} />

      {oauth.isError ? <Text color="danger">{apiErrorMessage(oauth.error)}</Text> : null}
    </View>
  );
}
