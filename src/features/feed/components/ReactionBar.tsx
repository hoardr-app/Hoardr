import React from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { useIsOnline } from '@shared/offline/network';
import { REACTION_EMOJI, REACTION_TYPES, useSetReaction, type Post, type ReactionType } from '../api';

/**
 * The four reactions with their counts. Tap one to react with it; tap your
 * current one again to take it back (one reaction per person per post).
 */
export function ReactionBar({ post }: { post: Post }) {
  const theme = useTheme();
  const { t } = useTranslation('feed');
  const online = useIsOnline();
  const setReaction = useSetReaction();

  const toggle = (type: ReactionType) => {
    if (!online) {
      Alert.alert(t('reactions.offline'));
      return;
    }
    setReaction.mutate(
      { post, type: post.myReaction === type ? null : type },
      { onError: () => Alert.alert(t('reactions.failed')) },
    );
  };

  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing.xs }} accessibilityRole="toolbar" accessibilityLabel={t('reactions.label')}>
      {REACTION_TYPES.map(type => {
        const count = post.reactionCounts[type];
        const mine = post.myReaction === type;
        return (
          <Pressable
            key={type}
            accessibilityRole="button"
            accessibilityLabel={t('reactions.buttonA11y', { label: t(`reactions.${type}`), count })}
            accessibilityState={{ selected: mine }}
            accessibilityHint={mine ? t('reactions.hint') : undefined}
            onPress={() => toggle(type)}
            hitSlop={theme.spacing.xxs}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.xxs,
              minHeight: 32,
              paddingHorizontal: theme.spacing.sm,
              borderRadius: theme.radii.pill,
              borderWidth: 1,
              borderColor: mine ? theme.colors.brand : theme.colors.border,
              backgroundColor: mine ? theme.colors.background : 'transparent',
              opacity: pressed ? 0.7 : 1,
            })}>
            <Text>{REACTION_EMOJI[type]}</Text>
            {count > 0 ? (
              <Text variant="caption" color={mine ? 'brand' : 'secondary'}>
                {count}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
