import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Bell } from 'lucide-react-native';
import { Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { useUnreadCount } from '../api';

/** A bell (styled like the tab bar icons) with the unread count; opens the notifications inbox. */
export function NotificationBell({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('notifications');
  const count = useUnreadCount().data ?? 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('bell', { count })} onPress={onPress} hitSlop={theme.spacing.md}>
      <Bell color={theme.colors.textSecondary} size={24} />
      {count > 0 ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: 'absolute',
            top: -4,
            right: -8,
            minWidth: 18,
            height: 18,
            paddingHorizontal: 4,
            borderRadius: 9,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.danger,
          }}>
          <Text variant="caption" color="inverse" style={{ fontWeight: theme.typography.weights.bold }}>
            {count > 99 ? '99+' : count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
