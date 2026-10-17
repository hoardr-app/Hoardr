import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '@shared/theme/ThemeProvider';
import { Button } from './Button';

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

test('fires onPress when enabled', async () => {
  const onPress = jest.fn();
  const { getByRole } = await renderWithTheme(<Button label="Save item" onPress={onPress} />);

  fireEvent.press(getByRole('button', { name: 'Save item' }));

  expect(onPress).toHaveBeenCalledTimes(1);
});

test('does not fire onPress while loading', async () => {
  const onPress = jest.fn();
  const { getByRole } = await renderWithTheme(<Button label="Save item" onPress={onPress} loading />);

  fireEvent.press(getByRole('button', { name: 'Save item' }));

  expect(onPress).not.toHaveBeenCalled();
});
