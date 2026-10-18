import React from 'react';
import { useTranslation } from 'react-i18next';
import { PlaceholderScreen } from '@shared/components';

export function DiscoverScreen() {
  const { t } = useTranslation('app');
  return <PlaceholderScreen title={t('tabs.discover')} subtitle={t('placeholders.discover')} />;
}
