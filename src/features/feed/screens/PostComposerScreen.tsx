import React, { useEffect } from 'react';
import { Alert, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, Card, ProgressBar, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { pickPhotoFromLibrary } from '@shared/camera/gallery';
import { useIsOnline } from '@shared/offline/network';
import { toFileUri } from '@shared/utils/image';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useItem } from '@features/collection/api';
import { Thumbnail } from '@features/collection/components/Thumbnail';
import { useGroup } from '@features/groups/api';
import { MAX_POST_LENGTH, useCreatePost } from '../api';
import { isDraftEmpty, usePostDraft } from '../draftStore';

type Props = NativeStackScreenProps<RootStackParamList, 'PostComposer'>;

const STAGE_KEY = { preparing: 'composer.preparing', uploading: 'composer.uploading', finishing: 'composer.finishing' } as const;

function LinkedItem({ itemId, onRemove }: { itemId: string; onRemove: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('feed');
  // Your own item: from the collection saved on this device.
  const item = useItem(itemId);
  const title = item.data?.title ?? '…';
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, padding: theme.spacing.sm }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }} accessible accessibilityLabel={t('composer.linkedItemA11y', { title })}>
        <Thumbnail uri={item.data?.photos?.[0]?.url} label={title} size={48} />
        <Text style={{ flex: 1, fontWeight: theme.typography.weights.medium }} numberOfLines={2}>
          {title}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('composer.removeItem')} onPress={onRemove} hitSlop={theme.spacing.md}>
        <Text color="secondary" variant="title">
          ×
        </Text>
      </Pressable>
    </Card>
  );
}

/**
 * Write a post: text, an optional photo (camera or library) and an optional
 * item from your public collections. The draft survives leaving the screen.
 */
export function PostComposerScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['feed', 'common', 'groups']);
  const online = useIsOnline();
  const draft = usePostDraft();
  const create = useCreatePost();
  const presetItemId = route.params?.itemId;
  const groupId = route.params?.groupId;
  const group = useGroup(groupId ?? '', { enabled: Boolean(groupId) });
  const setItem = usePostDraft(s => s.setItem);

  // "Share this find" from an item.
  useEffect(() => {
    if (presetItemId) setItem(presetItemId);
  }, [presetItemId, setItem]);

  const text = draft.text.trim();
  const canPost = online && !create.isPending && (text.length > 0 || draft.photoPath !== null);

  const choosePhoto = async () => {
    try {
      const uri = await pickPhotoFromLibrary();
      if (uri) draft.setPhoto(uri);
    } catch (e) {
      Alert.alert(e instanceof Error ? e.message : t('common:photo.libraryFailed'));
    }
  };

  const post = () =>
    create.mutate(
      { id: draft.id, text: draft.text, photoPath: draft.photoPath, itemId: draft.itemId, groupId: groupId ?? null },
      {
        onSuccess: () => {
          draft.reset();
          navigation.goBack();
        },
      },
    );

  const discard = () =>
    Alert.alert(t('composer.discardTitle'), undefined, [
      { text: t('common:actions.cancel'), style: 'cancel' },
      {
        text: t('composer.discard'),
        style: 'destructive',
        onPress: () => {
          draft.reset();
          navigation.goBack();
        },
      },
    ]);

  return (
    <ScrollView style={{ backgroundColor: theme.colors.background }} contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }} keyboardShouldPersistTaps="handled">
      {!online ? (
        <Card accessibilityRole="alert">
          <Text>{t('composer.offline')}</Text>
        </Card>
      ) : null}
      {groupId ? (
        <Text color="secondary" style={{ fontWeight: theme.typography.weights.medium }}>
          {t('groups:composer.postingIn', { name: group.data?.name ?? '…' })}
        </Text>
      ) : null}

      <View style={{ gap: theme.spacing.xs }}>
        <TextInput
          accessibilityLabel={t('composer.textLabel')}
          placeholder={t('composer.textPlaceholder')}
          placeholderTextColor={theme.colors.textSecondary}
          value={draft.text}
          onChangeText={draft.setText}
          multiline
          autoFocus={!presetItemId}
          maxLength={MAX_POST_LENGTH}
          editable={!create.isPending}
          style={{
            minHeight: 120,
            textAlignVertical: 'top',
            borderWidth: 1,
            borderColor: theme.colors.border,
            borderRadius: theme.radii.md,
            padding: theme.spacing.md,
            color: theme.colors.textPrimary,
            backgroundColor: theme.colors.surface,
          }}
        />
        {draft.text.length > MAX_POST_LENGTH - 200 ? (
          <Text variant="caption" color="secondary" style={{ textAlign: 'right' }}>
            {t('composer.remaining', { count: MAX_POST_LENGTH - draft.text.length })}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="caption" color="secondary">
          {t('composer.photo')}
        </Text>
        {draft.photoPath ? (
          <View style={{ gap: theme.spacing.sm }}>
            <Image
              source={{ uri: toFileUri(draft.photoPath) }}
              accessibilityLabel={t('composer.photoPreview')}
              style={{ width: '100%', aspectRatio: 1, borderRadius: theme.radii.md, backgroundColor: theme.colors.border }}
            />
            <Button label={t('composer.removePhoto')} variant="secondary" disabled={create.isPending} onPress={() => draft.setPhoto(null)} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
            <View style={{ flex: 1 }}>
              <Button label={t('composer.takePhoto')} variant="secondary" onPress={() => navigation.navigate('PostPhotoCapture')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('composer.chooseFromLibrary')} variant="secondary" onPress={() => void choosePhoto()} />
            </View>
          </View>
        )}
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="caption" color="secondary">
          {t('composer.item')}
        </Text>
        {draft.itemId ? (
          <LinkedItem itemId={draft.itemId} onRemove={() => draft.setItem(null)} />
        ) : (
          <Button label={t('composer.linkItem')} variant="secondary" onPress={() => navigation.navigate('LinkItemPicker')} />
        )}
      </View>

      {create.isPending && create.stage !== 'idle' ? (
        <Card style={{ gap: theme.spacing.sm }} accessibilityLiveRegion="polite">
          <Text>{t(STAGE_KEY[create.stage])}</Text>
          <ProgressBar progress={create.stage === 'uploading' ? create.progress : create.stage === 'finishing' ? 1 : 0} accessibilityLabel={t('composer.progress')} />
        </Card>
      ) : null}
      {create.isError ? (
        <Text color="danger" accessibilityRole="alert">
          {apiErrorMessage(create.error)}
        </Text>
      ) : null}
      {!text && !draft.photoPath ? (
        <Text variant="caption" color="secondary">
          {t('composer.needsContent')}
        </Text>
      ) : null}

      <Button label={t('composer.post')} onPress={post} loading={create.isPending} disabled={!canPost} />
      {!isDraftEmpty(draft) ? <Button label={t('composer.discard')} variant="secondary" disabled={create.isPending} onPress={discard} /> : null}
    </ScrollView>
  );
}
