import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { EmptyState, InfiniteList, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useUserSearch } from '../api';
import { UserRow } from '../components/UserRow';
import { UserListSkeleton } from '../components/UserListSkeleton';

type Props = NativeStackScreenProps<RootStackParamList, 'UserSearch'>;

const DEBOUNCE_MS = 300;

/** Find other collectors by name (to follow them, or look at their collections). */
export function UserSearchScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('profile');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');

  // Don't search on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const results = useUserSearch(q);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={{ padding: theme.spacing.lg, paddingBottom: 0 }}>
        <TextField
          label={t('search.label')}
          placeholder={t('search.placeholder')}
          value={text}
          onChangeText={setText}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => setQ(text.trim())}
        />
      </View>
      {q ? (
        <InfiniteList
          query={results}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: theme.spacing.lg }}
          renderItem={({ item }) => <UserRow user={item} onPress={() => navigation.push('UserProfile', { userId: item.id })} />}
          skeleton={<UserListSkeleton />}
          empty={{ title: t('search.noResults', { q }) }}
        />
      ) : (
        <EmptyState title={t('search.prompt')} />
      )}
    </View>
  );
}
