import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { usePostDraft } from '../draftStore';
import { LinkItemPickerScreen } from './LinkItemPickerScreen';

const navigation = { goBack: jest.fn(), setOptions: jest.fn() };

const collection = (id: string, name: string, visibility: 'public' | 'private') => ({
  id,
  userId: 'u_demo',
  name,
  visibility,
  isTradeable: visibility === 'public',
  itemKind: 'physical',
  itemCount: 1,
  totalEstimatedValue: 0,
  coverPhotoUrl: null,
  createdAt: '2026-01-01T00:00:00Z',
});

beforeEach(() => {
  navigation.goBack.mockClear();
  usePostDraft.getState().reset();
});

test('only public collections are offered, and picking an item links it', async () => {
  mockApi({
    'GET /collections': { body: { data: [collection('col_lego', 'LEGO Star Wars', 'public'), collection('col_steam', 'Steam Library', 'private')] } },
    'GET /collections/{id}/items': {
      body: {
        data: [{ id: 'item_xwing', collectionId: 'col_lego', title: 'X-Wing', conditionGrade: 'sealed', isOpenToTrade: false, tags: [], photos: [], createdAt: '2026-01-01T00:00:00Z' }],
      },
    },
  });
  const { findByRole, queryByRole } = await renderWithProviders(
    <LinkItemPickerScreen navigation={navigation as never} route={{ key: 'k', name: 'LinkItemPicker' }} />,
  );

  await fireEvent.press(await findByRole('button', { name: /^LEGO Star Wars/ }));
  expect(queryByRole('button', { name: /^Steam Library/ })).toBeNull();

  await fireEvent.press(await findByRole('button', { name: /^X-Wing/ }));
  expect(usePostDraft.getState().itemId).toBe('item_xwing');
  expect(navigation.goBack).toHaveBeenCalled();
});

test('with no public collection it explains why there is nothing to link', async () => {
  mockApi({ 'GET /collections': { body: { data: [collection('col_steam', 'Steam Library', 'private')] } } });
  const { findByText } = await renderWithProviders(<LinkItemPickerScreen navigation={navigation as never} route={{ key: 'k', name: 'LinkItemPicker' }} />);

  expect(await findByText('No public collections')).toBeTruthy();
});
