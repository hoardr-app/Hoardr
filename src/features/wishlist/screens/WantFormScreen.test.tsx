import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { catalogItem, want } from '../testing';
import { WantFormScreen, type WantPrefill } from './WantFormScreen';

const navigation = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };

function renderForm(params?: { entryId: string } | { prefill?: WantPrefill }) {
  return renderWithProviders(<WantFormScreen navigation={navigation as never} route={{ key: 'k', name: 'WantForm', params }} />);
}

beforeEach(() => Object.values(navigation).forEach(fn => fn.mockClear()));

const falcon = catalogItem('cat_falcon', 'LEGO Star Wars Millennium Falcon UCS');

test('search the catalog, pick an entry, set priority and notes, add it', async () => {
  const calls = mockApi({
    'GET /catalog/search': { body: { data: [falcon] } },
    'POST /wishlist': { status: 201, body: want('w9', { catalogItemId: 'cat_falcon', title: falcon.name, priority: 'high' }) },
  });
  const { getByLabelText, findByRole, getByRole } = await renderForm();

  await fireEvent.changeText(getByLabelText('What are you looking for?'), 'falcon');
  await fireEvent.press(await findByRole('button', { name: falcon.name }));
  expect(calls.find(c => c.path.startsWith('/catalog/search'))).toBeTruthy();

  await fireEvent.press(getByRole('radio', { name: 'High' }));
  await fireEvent.changeText(getByLabelText('Notes (optional)'), '  sealed only ');
  await fireEvent.press(getByRole('button', { name: 'Add to wishlist' }));

  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  const post = calls.find(c => c.method === 'POST');
  expect(post?.body).toMatchObject({ catalogItemId: 'cat_falcon', priority: 'high', notes: 'sealed only' });
  expect(post?.body).not.toHaveProperty('title');
  expect((post?.body as { id: string }).id).toMatch(/^[0-9a-f-]{36}$/);
});

test('or add it as typed — the title stays editable', async () => {
  const calls = mockApi({
    'GET /catalog/search': { body: { data: [] } },
    'POST /wishlist': { status: 201, body: want('w9', { title: 'Razor Crest' }) },
  });
  const { getByLabelText, findByText, getByRole } = await renderForm();

  await fireEvent.changeText(getByLabelText('What are you looking for?'), 'Razor Crst');
  expect(await findByText('Nothing in the catalog for “Razor Crst”.')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Add “Razor Crst” as typed' }));
  await fireEvent.changeText(getByLabelText('Title'), 'Razor Crest');
  await fireEvent.press(getByRole('button', { name: 'Add to wishlist' }));

  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  expect(calls.find(c => c.method === 'POST')?.body).toMatchObject({ title: 'Razor Crest', priority: 'normal', notes: null });
});

test('the server saying it is already wanted is shown, and the form stays', async () => {
  mockApi({
    'GET /catalog/search': { body: { data: [falcon] } },
    'POST /wishlist': { status: 409, body: { error: { code: 'already_wanted', message: '"Millennium Falcon" is already on your wishlist' } } },
  });
  const { getByLabelText, findByRole, getByRole, findByText } = await renderForm();

  await fireEvent.changeText(getByLabelText('What are you looking for?'), 'falcon');
  await fireEvent.press(await findByRole('button', { name: falcon.name }));
  await fireEvent.press(getByRole('button', { name: 'Add to wishlist' }));

  expect(await findByText('"Millennium Falcon" is already on your wishlist')).toBeTruthy();
  expect(navigation.goBack).not.toHaveBeenCalled();
});

test('the scanner comes back with a catalog entry, or with a barcode it does not know', async () => {
  mockApi({});
  const scanned = await renderForm({ prefill: { catalogItem: falcon } });
  expect(scanned.getByText(falcon.name)).toBeTruthy();
  expect(scanned.getByRole('button', { name: 'Add to wishlist' })).toBeTruthy();
  await scanned.unmount();

  const unknown = await renderForm({ prefill: { unknownBarcode: '0123456789012' } });
  expect(unknown.getByText('The catalog doesn’t know barcode 0123456789012 — type what it is instead.')).toBeTruthy();
  await fireEvent.press(unknown.getByRole('button', { name: 'Scan a barcode' }));
  expect(navigation.navigate).toHaveBeenCalledWith('BarcodeScanner', { purpose: 'want' });
});

test('editing changes priority and notes, and a free-text title; removing asks first', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(b => b.style === 'destructive')?.onPress?.();
  });
  const existing = want('w1', { title: 'Razor Crest', priority: 'low', notes: 'any' });
  const calls = mockApi({
    'GET /wishlist': { body: { data: [existing] } },
    'PATCH /wishlist/{id}': { body: { ...existing, title: 'Razor Crest UCS', priority: 'high', notes: null } },
    'DELETE /wishlist/{id}': { status: 204 },
  });
  const { findByLabelText, getByLabelText, getByRole } = await renderForm({ entryId: 'w1' });

  await fireEvent.changeText(await findByLabelText('Title'), 'Razor Crest UCS');
  await fireEvent.press(getByRole('radio', { name: 'High' }));
  await fireEvent.changeText(getByLabelText('Notes (optional)'), '');
  await fireEvent.press(getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(navigation.goBack).toHaveBeenCalledTimes(1));
  expect(calls.find(c => c.method === 'PATCH')?.body).toEqual({ title: 'Razor Crest UCS', priority: 'high', notes: null });

  await fireEvent.press(getByRole('button', { name: 'Remove from wishlist' }));
  await waitFor(() => expect(navigation.goBack).toHaveBeenCalledTimes(2));
  expect(calls.some(c => c.method === 'DELETE' && c.path === '/wishlist/w1')).toBe(true);
  alert.mockRestore();
});

test('a catalog want keeps the catalog name (no title field)', async () => {
  mockApi({ 'GET /wishlist': { body: { data: [want('w2', { title: falcon.name, catalogItemId: 'cat_falcon' })] } } });
  const { findByText, queryByLabelText } = await renderForm({ entryId: 'w2' });

  expect(await findByText(falcon.name)).toBeTruthy();
  expect(queryByLabelText('Title')).toBeNull();
});
