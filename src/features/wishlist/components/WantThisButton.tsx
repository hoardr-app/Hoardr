import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Text } from '@shared/components';
import { apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import { useTheme } from '@shared/theme/ThemeProvider';
import { findWant, useAddWant, useWishlist } from '../api';

/**
 * "Want this" on someone else's item: adds it to your wishlist (by its
 * catalog entry when it has one, otherwise by title), or says it's already
 * there.
 */
export function WantThisButton({ title, catalogItemId }: { title: string; catalogItemId: string | null | undefined }) {
  const theme = useTheme();
  const { t } = useTranslation('wishlist');
  const online = useIsOnline();
  const wishlist = useWishlist();
  const add = useAddWant();
  const existing = wishlist.data ? findWant(wishlist.data, { catalogItemId, title }) : undefined;

  if (existing) {
    return (
      <View accessible accessibilityLabel={t('wantThis.a11yAdded', { title })}>
        <Badge label={t('wantThis.added')} tone="success" />
      </View>
    );
  }
  // Already added on another device: the server says so (409), and the refetch shows it.
  const alreadyWanted = (add.error as { error?: { code?: string } } | null)?.error?.code === 'already_wanted';
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Button
        label={t('wantThis.add')}
        variant="secondary"
        loading={add.isPending}
        disabled={!online || wishlist.isPending}
        onPress={() =>
          add.mutate(
            { ...(catalogItemId ? { catalogItemId } : { title }), priority: 'normal', notes: null },
            { onError: () => void wishlist.refetch() },
          )
        }
      />
      {add.isError && !alreadyWanted ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {apiErrorMessage(add.error)}
        </Text>
      ) : null}
    </View>
  );
}
