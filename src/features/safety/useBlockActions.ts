import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useIsOnline } from '@shared/offline/network';
import { useSetBlocked } from './api';

/**
 * Block (after a confirmation that says what blocking does) and unblock.
 * Online-only: explains itself instead of acting when offline.
 */
export function useBlockActions() {
  const { t } = useTranslation(['safety', 'common']);
  const online = useIsOnline();
  const setBlocked = useSetBlocked();

  const run = (userId: string, blocked: boolean, onDone?: () => void) => {
    if (!online) {
      Alert.alert(t('block.offline'));
      return;
    }
    setBlocked.mutate({ userId, blocked }, { onSuccess: onDone, onError: () => Alert.alert(t('block.failed')) });
  };

  const confirmBlock = (user: { id: string; name: string }, onDone?: () => void) =>
    Alert.alert(t('block.confirmTitle', { name: user.name }), t('block.confirmBody'), [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('block.block', { name: user.name }), style: 'destructive', onPress: () => run(user.id, true, onDone) },
    ]);

  const unblock = (userId: string, onDone?: () => void) => run(userId, false, onDone);

  return { confirmBlock, unblock, isPending: setBlocked.isPending };
}
