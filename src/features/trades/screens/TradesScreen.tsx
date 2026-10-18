import React from 'react';
import { useTranslation } from 'react-i18next';
import { PlaceholderScreen } from '@shared/components';

export function TradesScreen() {
  const { t } = useTranslation('app');
  return <PlaceholderScreen title={t('tabs.trades')} subtitle={t('placeholders.trades')} />;
}
