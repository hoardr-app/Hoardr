import React, { useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Chip, StarRating, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import { formatDate } from '@shared/utils/format';
import { useCollections, useItems } from '@features/collection/api';
import { useCancelTrade, type Trade, type TradeItem } from '../api';

const PHOTO_SIZE = 96;
const MAX_REASON = 500;

type Confirmation = Trade['confirmations']['you'];

function ConfirmationRow({ label, confirmation, photoLabel, pendingPhoto }: { label: string; confirmation: Confirmation; photoLabel: string; pendingPhoto?: string }) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Text
          color={confirmation ? 'success' : 'secondary'}
          style={{ fontWeight: theme.typography.weights.bold }}
          accessibilityElementsHidden
          importantForAccessibility="no">
          {confirmation ? '✓' : '○'}
        </Text>
        <View style={{ flex: 1 }}>
          <Text>{label}</Text>
          <Text variant="caption" color="secondary">
            {confirmation ? t('handover.confirmedOn', { date: formatDate(confirmation.confirmedAt) }) : t('handover.notYet')}
          </Text>
        </View>
      </View>
      {confirmation?.photoUrl ? (
        <Image
          source={{ uri: confirmation.photoUrl }}
          accessibilityLabel={photoLabel}
          style={{ width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: theme.radii.md, backgroundColor: theme.colors.border }}
        />
      ) : confirmation && pendingPhoto ? (
        <Text variant="caption" color="secondary">
          {pendingPhoto}
        </Text>
      ) : null}
    </View>
  );
}

/** Calling off an accepted trade, with a reason the partner will see. Opens inline. */
function CancelTradeForm({ trade }: { trade: Trade }) {
  const theme = useTheme();
  const { t } = useTranslation(['trades', 'common']);
  const online = useIsOnline();
  const cancel = useCancelTrade(trade.id);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  if (!open) {
    return <Button label={t('handover.cancel')} variant="secondary" onPress={() => setOpen(true)} />;
  }
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <TextField
        label={t('handover.cancelReasonLabel')}
        placeholder={t('handover.cancelReasonPlaceholder')}
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={MAX_REASON}
        autoFocus
      />
      <Text variant="caption" color="secondary">
        {t('handover.cancelNote', { name: trade.partner.displayName })}
      </Text>
      {cancel.isError ? (
        <Text color="danger" accessibilityRole="alert">
          {apiErrorMessage(cancel.error)}
        </Text>
      ) : null}
      <Button
        label={t('handover.cancelConfirm')}
        variant="danger"
        loading={cancel.isPending}
        disabled={!reason.trim()}
        onPress={() => (online ? cancel.mutate(reason) : Alert.alert(t('actions.offline')))}
      />
      <Button label={t('handover.keep')} variant="secondary" disabled={cancel.isPending} onPress={() => setOpen(false)} />
    </View>
  );
}

/**
 * An accepted trade: has each side received the other's items? Each
 * confirmation comes with a proof photo. Until you've confirmed, you can
 * confirm or call the trade off.
 */
export function HandoverSection({ trade, onConfirm }: { trade: Trade; onConfirm: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const online = useIsOnline();
  const name = trade.partner.displayName;
  const allowed = trade.allowedActions;

  return (
    <View style={{ gap: theme.spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        {t('handover.heading')}
      </Text>
      <Card style={{ gap: theme.spacing.md }}>
        <ConfirmationRow label={t('handover.you', { name })} confirmation={trade.confirmations.you} photoLabel={t('handover.photoYours')} />
        <ConfirmationRow
          label={t('handover.partner', { name })}
          confirmation={trade.confirmations.partner}
          photoLabel={t('handover.photoTheirs', { name })}
          pendingPhoto={t('handover.photoPending')}
        />
      </Card>
      {allowed.includes('confirm_received') ? (
        <View style={{ gap: theme.spacing.xs }}>
          <Button label={t('handover.confirm')} onPress={() => (online ? onConfirm() : Alert.alert(t('actions.offline')))} />
          <Text variant="caption" color="secondary">
            {t('handover.confirmHint')}
          </Text>
        </View>
      ) : null}
      {allowed.includes('cancel') ? <CancelTradeForm trade={trade} /> : null}
    </View>
  );
}

/**
 * Adding what you received to one of your collections: pick the collection,
 * then each item opens the add-item form pre-filled with its title, condition
 * and estimated value.
 */
function ReceivedItems({ items, onAdd, onNewCollection }: { items: TradeItem[]; onAdd: (collectionId: string, item: TradeItem) => void; onNewCollection: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const collections = useCollections();
  const [chosen, setChosen] = useState<string | null>(null);
  const list = collections.data ?? [];
  const collectionId = chosen ?? list[0]?.id ?? null;
  // Already added (found on the emulator: the button stayed, inviting a duplicate).
  // Same title in the chosen collection = it's there.
  const inCollection = useItems(collectionId ?? undefined).data ?? [];
  const collectionName = list.find(c => c.id === collectionId)?.name ?? '';

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="title" accessibilityRole="header">
        {t('completed.received')}
      </Text>
      {collectionId ? (
        <>
          <Text color="secondary">{t('completed.receivedHint')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={t('completed.addTo')}>
            {list.map(c => (
              <Chip key={c.id} label={c.name} selected={c.id === collectionId} onPress={() => setChosen(c.id)} />
            ))}
          </View>
          {items.map(item =>
            inCollection.some(i => i.title === item.title) ? (
              <Text key={item.id} color="success">
                {t('completed.added', { title: item.title, collection: collectionName })}
              </Text>
            ) : (
              <Button key={item.id} label={t('completed.addItem', { title: item.title })} variant="secondary" onPress={() => onAdd(collectionId, item)} />
            ),
          )}
        </>
      ) : collections.isPending ? null : (
        <>
          <Text color="secondary">{t('completed.noCollections')}</Text>
          <Button label={t('completed.createCollection')} variant="secondary" onPress={onNewCollection} />
        </>
      )}
    </View>
  );
}

function RatingLine({ heading, rating }: { heading: string; rating: NonNullable<Trade['ratings']['you']> }) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  return (
    <View style={{ gap: theme.spacing.xxs }}>
      <Text variant="caption" color="secondary">
        {heading}
      </Text>
      <StarRating value={rating.score} />
      {rating.comment ? <Text>{t('completed.comment', { text: rating.comment })}</Text> : null}
    </View>
  );
}

/** A completed trade: put what you received into a collection, and the ratings both ways. */
export function CompletedSection({
  trade,
  onAddItem,
  onNewCollection,
  onRate,
}: {
  trade: Trade;
  onAddItem: (collectionId: string, item: TradeItem) => void;
  onNewCollection: () => void;
  onRate: () => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const name = trade.partner.displayName;
  return (
    <View style={{ gap: theme.spacing.lg }}>
      <ReceivedItems items={trade.youGet} onAdd={onAddItem} onNewCollection={onNewCollection} />
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="title" accessibilityRole="header">
          {t('completed.ratings')}
        </Text>
        <Card style={{ gap: theme.spacing.md }}>
          {trade.ratings.you ? (
            <RatingLine heading={t('completed.yourRating', { name })} rating={trade.ratings.you} />
          ) : (
            <Button label={t('completed.rate', { name })} onPress={onRate} />
          )}
          {trade.ratings.partner ? (
            <RatingLine heading={t('completed.theirRating', { name })} rating={trade.ratings.partner} />
          ) : (
            <Text color="secondary">{t('completed.notRatedYet', { name })}</Text>
          )}
        </Card>
      </View>
    </View>
  );
}
