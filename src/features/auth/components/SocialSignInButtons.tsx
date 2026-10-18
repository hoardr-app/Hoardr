import React from 'react';
import { View } from 'react-native';
import { Button, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useOAuthSignIn } from '../api';
import { isAppleSignInAvailable } from '../oauth';

export function SocialSignInButtons() {
  const theme = useTheme();
  const oauth = useOAuthSignIn();
  const pendingProvider = oauth.isPending ? oauth.variables : null;

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <View style={{ flex: 1, height: 1, backgroundColor: theme.colors.border }} />
        <Text variant="caption" color="secondary">
          or
        </Text>
        <View style={{ flex: 1, height: 1, backgroundColor: theme.colors.border }} />
      </View>

      {/* Apple's guidelines require its button to be at least as prominent as other providers'. */}
      {isAppleSignInAvailable() ? (
        <Button
          label="Continue with Apple"
          variant="secondary"
          loading={pendingProvider === 'apple'}
          disabled={oauth.isPending}
          onPress={() => oauth.mutate('apple')}
        />
      ) : null}
      <Button
        label="Continue with Google"
        variant="secondary"
        loading={pendingProvider === 'google'}
        disabled={oauth.isPending}
        onPress={() => oauth.mutate('google')}
      />

      {oauth.isError ? <Text color="danger">{apiErrorMessage(oauth.error)}</Text> : null}
    </View>
  );
}
