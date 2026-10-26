import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button, Card, ErrorState, Skeleton, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useUserProfile } from '@features/profile/api';
import {
  tradeErrorCode,
  tradeKeys,
  useCounterTrade,
  useMyTradeableItems,
  useProposeTrade,
  useTrade,
  useUserTradeableItems,
  type TradeItem,
} from '../api';
import { useTradeDraft } from '../draftStore';
import { TradeItemRow } from '../components/TradeItemRow';
import { TradeTerms } from '../components/TradeTerms';

type Props = NativeStackScreenProps<RootStackParamList, 'TradeComposer'>;

const MAX_MESSAGE = 500;

const idsKey = (ids: string[] | undefined) => (ids ?? []).join(',');
const idsFromKey = (key: string) => (key ? key.split(',') : []);

/**
 * Put together a trade offer — or a counteroffer to an open trade: pick what
 * you'd get and what you'd give, add a message, then review the exact terms
 * (shown the way the other side will see them) before sending.
 */
export function TradeComposerScreen({ navigation, route }: Props) {
  const { t } = useTranslation('trades');
  const params = route.params;
  const counterTradeId = 'tradeId' in params ? params.tradeId : null;

  useLayoutEffect(() => {
    navigation.setOptions({ title: counterTradeId ? t('composer.counterTitle') : t('composer.proposeTitle') });
  }, [navigation, counterTradeId, t]);

  if (counterTradeId) {
    return <CounterComposer tradeId={counterTradeId} onSent={() => navigation.goBack()} />;
  }
  if (!('partnerId' in params)) return null;
  return (
    <ProposeComposer
      partnerId={params.partnerId}
      preselect={{ youGive: params.youGive, youGet: params.youGet }}
      onSent={tradeId => navigation.replace('TradeDetail', { tradeId })}
    />
  );
}

function ProposeComposer({
  partnerId,
  preselect,
  onSent,
}: {
  partnerId: string;
  preselect: { youGive?: string[]; youGet?: string[] };
  onSent: (tradeId: string) => void;
}) {
  const profile = useUserProfile(partnerId);
  const propose = useProposeTrade();
  const start = useTradeDraft(s => s.start);
  // As strings, so the effect runs when the composer is opened (or opened
  // again for another item) — not for every new array from the route.
  const giveKey = idsKey(preselect.youGive);
  const getKey = idsKey(preselect.youGet);

  useEffect(() => {
    start({ kind: 'propose', partnerId }, { youGive: idsFromKey(giveKey), youGet: idsFromKey(getKey) });
  }, [partnerId, giveKey, getKey, start]);

  if (profile.isError && !profile.data) {
    return <ErrorState message={apiErrorMessage(profile.error)} onRetry={() => void profile.refetch()} />;
  }
  return (
    <Composer
      partnerId={partnerId}
      partnerName={profile.data?.displayName ?? ''}
      mode="propose"
      sending={propose.isPending}
      sendError={propose.error}
      onSend={(terms, done) => propose.mutate({ partnerId, ...terms }, { onSuccess: trade => done(() => onSent(trade.id)) })}
    />
  );
}

function CounterComposer({ tradeId, onSent }: { tradeId: string; onSent: () => void }) {
  const { t } = useTranslation('trades');
  const trade = useTrade(tradeId);
  const counter = useCounterTrade(tradeId);
  const start = useTradeDraft(s => s.start);
  const data = trade.data;
  const versionId = data?.currentVersionId;
  const giveKey = idsKey(data?.youGive.map(i => i.id));
  const getKey = idsKey(data?.youGet.map(i => i.id));

  // Start from the current terms (a newer version starts a fresh draft).
  useEffect(() => {
    if (versionId) start({ kind: 'counter', tradeId, versionId }, { youGive: idsFromKey(giveKey), youGet: idsFromKey(getKey) });
  }, [tradeId, versionId, giveKey, getKey, start]);

  if (trade.isError && !data) {
    return <ErrorState message={apiErrorMessage(trade.error)} onRetry={() => void trade.refetch()} />;
  }
  if (data && !data.allowedActions.includes('counter')) {
    return <ErrorState message={t('composer.notFound')} />;
  }
  return (
    <Composer
      partnerId={data?.partner.id ?? null}
      partnerName={data?.partner.displayName ?? ''}
      mode="counter"
      sending={counter.isPending}
      sendError={counter.error}
      onSend={(terms, done) => counter.mutate(terms, { onSuccess: () => done(onSent) })}
    />
  );
}

type ComposerProps = {
  partnerId: string | null;
  partnerName: string;
  mode: 'propose' | 'counter';
  sending: boolean;
  sendError: unknown;
  /** `done(next)` resets the draft and then runs `next` (navigation). */
  onSend: (terms: { id: string; youGive: string[]; youGet: string[]; message: string }, done: (next: () => void) => void) => void;
};

function Composer({ partnerId, partnerName, mode, sending, sendError, onSend }: ComposerProps) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const online = useIsOnline();
  const queryClient = useQueryClient();
  const draft = useTradeDraft();
  const mine = useMyTradeableItems();
  const theirs = useUserTradeableItems(partnerId);
  const [step, setStep] = useState<'pick' | 'review'>('pick');

  // Only items that can still be traded count, whatever the draft remembers.
  const chosen = (items: TradeItem[] | undefined, ids: string[]) => (items ?? []).filter(i => i.isAvailable && ids.includes(i.id));
  const youGive = chosen(mine.data, draft.youGive);
  const youGet = chosen(theirs.data, draft.youGet);
  const complete = youGive.length > 0 && youGet.length > 0;

  // Something went out of reach since the lists loaded: reload them, drop it, and go back to picking.
  const deselect = useTradeDraft(s => s.deselect);
  useEffect(() => {
    if (tradeErrorCode(sendError) !== 'item_unavailable') return;
    const itemIds = (sendError as { error?: { details?: { itemIds?: string[] } } }).error?.details?.itemIds ?? [];
    deselect(itemIds);
    void queryClient.invalidateQueries({ queryKey: tradeKeys.myTradeable });
    if (partnerId) void queryClient.invalidateQueries({ queryKey: tradeKeys.userTradeable(partnerId) });
    setStep('pick');
  }, [sendError, deselect, queryClient, partnerId]);

  const send = () =>
    onSend({ id: draft.id, youGive: youGive.map(i => i.id), youGet: youGet.map(i => i.id), message: draft.message }, next => {
      draft.reset();
      next();
    });

  const error =
    tradeErrorCode(sendError) === 'item_unavailable' ? t('composer.unavailable') : sendError ? apiErrorMessage(sendError) : null;

  if (step === 'review') {
    return (
      <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
        <View style={{ gap: theme.spacing.xs }}>
          <Text variant="title" accessibilityRole="header">
            {t('composer.reviewHeading')}
          </Text>
          <Text color="secondary">
            {t(mode === 'counter' ? 'composer.reviewCounterIntro' : 'composer.reviewIntro', { name: partnerName })}
          </Text>
        </View>
        <TradeTerms youGive={youGive} youGet={youGet} partnerName={partnerName} />
        {draft.message.trim() ? (
          <View style={{ gap: theme.spacing.xxs }}>
            <Text variant="caption" color="secondary">
              {t('composer.yourMessage')}
            </Text>
            <Text>{draft.message.trim()}</Text>
          </View>
        ) : null}
        {!online ? <Text color="secondary">{t('composer.offline')}</Text> : null}
        {error ? (
          <Text color="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Button
          label={t(mode === 'counter' ? 'composer.sendCounter' : 'composer.send')}
          loading={sending}
          disabled={!online || !complete}
          onPress={send}
        />
        <Button label={t('composer.edit')} variant="secondary" disabled={sending} onPress={() => setStep('pick')} />
      </ScrollView>
    );
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.xl }}>
      {error ? (
        <Text color="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <PickSection
        heading={t('composer.youGetHeading', { name: partnerName })}
        items={theirs.data}
        loading={theirs.isPending}
        empty={t('composer.theyHaveNothing', { name: partnerName })}
        selected={draft.youGet}
        onToggle={draft.toggleGet}
      />
      <PickSection
        heading={t('composer.youGiveHeading')}
        items={mine.data}
        loading={mine.isPending}
        empty={t('composer.youHaveNothing')}
        selected={draft.youGive}
        onToggle={draft.toggleGive}
      />
      <TextField
        label={t('composer.messageLabel')}
        placeholder={t('composer.messagePlaceholder')}
        value={draft.message}
        onChangeText={draft.setMessage}
        multiline
        maxLength={MAX_MESSAGE}
      />
      <View style={{ gap: theme.spacing.xs }}>
        {!complete ? (
          <Text variant="caption" color="secondary">
            {t('composer.pickBoth')}
          </Text>
        ) : null}
        <Button label={t('composer.review')} disabled={!complete} onPress={() => setStep('review')} />
      </View>
    </ScrollView>
  );
}

function PickSection({
  heading,
  items,
  loading,
  empty,
  selected,
  onToggle,
}: {
  heading: string;
  items: TradeItem[] | undefined;
  loading: boolean;
  empty: string;
  selected: string[];
  onToggle: (itemId: string) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="title" accessibilityRole="header">
        {heading}
      </Text>
      {loading ? (
        <View style={{ gap: theme.spacing.sm }} accessibilityLabel={t('composer.loadingItems')}>
          <Skeleton height={56} />
          <Skeleton height={56} />
        </View>
      ) : items?.length ? (
        <Card style={{ paddingVertical: theme.spacing.xs }}>
          {items.map(item =>
            item.isAvailable ? (
              <TradeItemRow key={item.id} item={item} selected={selected.includes(item.id)} onPress={() => onToggle(item.id)} />
            ) : (
              // Locked in another, accepted trade: shown, but can't be picked.
              <TradeItemRow key={item.id} item={item} showInTrade />
            ),
          )}
        </Card>
      ) : (
        <Text color="secondary">{empty}</Text>
      )}
    </View>
  );
}
