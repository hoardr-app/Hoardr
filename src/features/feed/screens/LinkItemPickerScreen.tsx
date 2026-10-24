import React, { useState } from 'react';
import { FlatList, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Chip, EmptyState, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { useOutboxStore } from '@shared/offline/outbox';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useCollections, useItems } from '@features/collection/api';
import { CollectionRow } from '@features/collection/components/CollectionRow';
import { ItemListRow } from '@features/collection/components/ItemCards';
import { isUnsynced } from '@features/collection/sync';
import { usePostDraft } from '../draftStore';

type Props = NativeStackScreenProps<RootStackParamList, 'LinkItemPicker'>;

/**
 * Pick one of your own items for a post: public collections only (others
 * couldn't see the rest), and only what has reached the server.
 */
export function LinkItemPickerScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('feed');
  const setItem = usePostDraft(s => s.setItem);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  useOutboxStore(s => s.ops); // re-render as things sync
  const collections = useCollections();
  const items = useItems(collectionId ?? undefined);

  const publicCollections = (collections.data ?? []).filter(c => c.visibility === 'public' && !isUnsynced(c.id));
  const linkable = (items.data ?? []).filter(i => !isUnsynced(i.id));

  if (!collectionId) {
    return (
      <FlatList
        style={{ backgroundColor: theme.colors.background }}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
        data={publicCollections}
        keyExtractor={c => c.id}
        ListHeaderComponent={
          publicCollections.length ? (
            <Text variant="caption" color="secondary">
              {t('linkItem.collections')}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => <CollectionRow collection={item} onPress={() => setCollectionId(item.id)} />}
        ListEmptyComponent={collections.isPending ? undefined : <EmptyState title={t('linkItem.noPublicTitle')} message={t('linkItem.noPublicMessage')} />}
      />
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
      data={linkable}
      keyExtractor={i => i.id}
      ListHeaderComponent={
        <View style={{ flexDirection: 'row' }}>
          <Chip label={`‹ ${t('linkItem.back')}`} accessibilityRole="button" onPress={() => setCollectionId(null)} />
        </View>
      }
      renderItem={({ item }) => (
        <ItemListRow
          item={item}
          onPress={() => {
            setItem(item.id);
            navigation.goBack();
          }}
        />
      )}
      ListEmptyComponent={items.isPending ? undefined : <EmptyState title={t('linkItem.emptyCollection')} />}
    />
  );
}
