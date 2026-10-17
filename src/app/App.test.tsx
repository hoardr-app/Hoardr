import React from 'react';
import { render } from '@testing-library/react-native';
import { App } from './App';

test('renders without crashing and lands on the auth screen when signed out', async () => {
  const { findByText } = await render(<App />);

  expect(await findByText('Welcome back')).toBeTruthy();
});
