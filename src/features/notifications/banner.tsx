import React, { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';
import { Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';

// A push that arrives while the app is open isn't shown by the OS, so it's
// shown here instead: a banner at the top that opens the link when tapped.

export type BannerMessage = { title: string; body?: string; link?: string };

type BannerState = {
  message: BannerMessage | null;
  show: (message: BannerMessage) => void;
  hide: () => void;
};

export const useBanner = create<BannerState>(set => ({
  message: null,
  show: message => set({ message }),
  hide: () => set({ message: null }),
}));

const VISIBLE_MS = 5000;

export function InAppBanner({ onOpen }: { onOpen: (link: string) => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('common');
  const message = useBanner(s => s.message);
  const hide = useBanner(s => s.hide);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(hide, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message, hide]);

  if (!message) return null;

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + theme.spacing.sm, left: theme.spacing.md, right: theme.spacing.md }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLiveRegion="polite"
        accessibilityLabel={[message.title, message.body].filter(Boolean).join('. ')}
        accessibilityHint={message.link ? t('banner.openHint') : undefined}
        onPress={() => {
          hide();
          if (message.link) onOpen(message.link);
        }}
        style={({ pressed }) => ({
          gap: theme.spacing.xxs,
          padding: theme.spacing.md,
          borderRadius: theme.radii.lg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
          opacity: pressed ? 0.9 : 1,
          elevation: 6,
          shadowColor: '#000',
          shadowOpacity: 0.15,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
        })}>
        <Text style={{ fontWeight: theme.typography.weights.bold }} numberOfLines={1}>
          {message.title}
        </Text>
        {message.body ? (
          <Text color="secondary" numberOfLines={2}>
            {message.body}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}
