import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '@shared/theme/ThemeProvider';
import { Avatar, initials } from './Avatar';
import { Chip } from './Chip';
import { ProgressBar } from './ProgressBar';
import { EmptyState, ErrorState } from './StateViews';

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

test('Chip exposes its selection state to screen readers', async () => {
  const { getByRole } = await renderWithTheme(<Chip label="Mint" selected />);

  expect(getByRole('radio', { name: 'Mint' }).props.accessibilityState).toMatchObject({ selected: true, checked: true });
});

test('ProgressBar reports a clamped percentage', async () => {
  const { getByRole, rerender } = await renderWithTheme(<ProgressBar progress={0.42} accessibilityLabel="Upload" />);
  expect(getByRole('progressbar', { name: 'Upload' }).props.accessibilityValue).toMatchObject({ now: 42 });

  await rerender(
    <ThemeProvider>
      <ProgressBar progress={1.7} accessibilityLabel="Upload" />
    </ThemeProvider>,
  );
  expect(getByRole('progressbar', { name: 'Upload' }).props.accessibilityValue).toMatchObject({ now: 100 });
});

test('ErrorState offers a retry', async () => {
  const onRetry = jest.fn();
  const { getByRole, getByText } = await renderWithTheme(<ErrorState message="Network down" onRetry={onRetry} />);

  expect(getByText('Network down')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test('EmptyState only shows an action when given both a label and a handler', async () => {
  const { queryByRole } = await renderWithTheme(<EmptyState title="Nothing here" actionLabel="Add" />);

  expect(queryByRole('button')).toBeNull();
});

test.each([
  ['Mira K.', 'MK'],
  ['jonas', 'J'],
  ['  Ana   Rosa  Ruiz ', 'AR'],
  ['', '?'],
])('initials(%j) is %j', (name, expected) => {
  expect(initials(name)).toBe(expected);
});

test('Avatar shows the photo when there is one, otherwise initials (hidden from screen readers either way)', async () => {
  const hidden = { includeHiddenElements: true };
  const { getByTestId, queryByText, queryByTestId, rerender } = await renderWithTheme(<Avatar uri="https://cdn/a.jpg" name="Mira K." />);
  expect(getByTestId('avatar-image', hidden).props.source).toEqual({ uri: 'https://cdn/a.jpg' });
  expect(queryByTestId('avatar-image')).toBeNull(); // not exposed to accessibility
  expect(queryByText('MK', hidden)).toBeNull();

  await rerender(
    <ThemeProvider>
      <Avatar uri={null} name="Mira K." />
    </ThemeProvider>,
  );
  expect(queryByText('MK', hidden)).toBeTruthy();
  expect(queryByTestId('avatar-image', hidden)).toBeNull();
});
