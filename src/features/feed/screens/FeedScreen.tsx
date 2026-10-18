import React from 'react';
import { useTranslation } from 'react-i18next';
import { PlaceholderScreen } from '@shared/components';

export function FeedScreen() {
  const { t } = useTranslation('app');
  return <PlaceholderScreen title={t('tabs.feed')} subtitle={t('placeholders.feed')} />;
}
