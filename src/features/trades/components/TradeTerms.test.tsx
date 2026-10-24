import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '@shared/theme/ThemeProvider';
import { tradeItem } from '../testing';
import { TradeItemRow } from './TradeItemRow';
import { TradeTerms } from './TradeTerms';

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

const xwing = tradeItem('i_xwing', { title: 'X-Wing', conditionGrade: 'sealed', estimatedValue: 85 });
const mewtwo = tradeItem('i_mewtwo', { title: 'Mewtwo', estimatedValue: 30 });
const slave = tradeItem('i_slave', { title: 'Slave I', estimatedValue: null });

test('shows both sides, each with who it goes to, a count and an estimated total', async () => {
  const { getByRole, getByText, getByLabelText } = await renderWithTheme(
    <TradeTerms youGive={[xwing, mewtwo]} youGet={[slave, tradeItem('i_falcon', { title: 'Falcon', estimatedValue: 850 })]} partnerName="Mira K." />,
  );

  expect(getByRole('header', { name: 'You give to Mira K., 2 items' })).toBeTruthy();
  expect(getByRole('header', { name: 'You get from Mira K., 2 items' })).toBeTruthy();
  expect(getByText('About $115.00')).toBeTruthy();
  // One value is unknown, so the total is a lower bound.
  expect(getByText('At least $850.00')).toBeTruthy();
  expect(getByLabelText('X-Wing, Sealed, worth about $85.00')).toBeTruthy();
});

test('flags problems only when asked to (the current terms of an open offer)', async () => {
  const gone = tradeItem('i_gone', { title: 'Gone', isAvailable: false });
  const edited = tradeItem('i_edited', { title: 'Edited', isChanged: true, conditionGrade: null });
  const ui = (showProblems: boolean) => (
    <ThemeProvider>
      <TradeTerms youGive={[gone]} youGet={[edited]} partnerName="Mira K." showProblems={showProblems} />
    </ThemeProvider>
  );
  const { queryByText, getByLabelText, rerender } = await render(ui(false));
  expect(queryByText('No longer available')).toBeNull();
  expect(queryByText(/can no longer be traded/)).toBeNull();

  await rerender(ui(true));
  expect(queryByText('1 item in this offer can no longer be traded — it can’t be accepted as it is.')).toBeTruthy();
  expect(queryByText('1 item was edited after it was offered — check it before you accept.')).toBeTruthy();
  expect(getByLabelText('Gone, Good, No longer available')).toBeTruthy();
  expect(getByLabelText('Edited, Edited since offered')).toBeTruthy();
});

test('items open with their side when pressable', async () => {
  const onPressItem = jest.fn();
  const { getByRole } = await renderWithTheme(<TradeTerms youGive={[xwing]} youGet={[slave]} partnerName="Mira K." onPressItem={onPressItem} />);

  await fireEvent.press(getByRole('button', { name: 'Slave I, Good' }));
  expect(onPressItem).toHaveBeenCalledWith(slave, 'get');
});

test('a selectable row is a checkbox with its state', async () => {
  const onPress = jest.fn();
  const { getByRole } = await renderWithTheme(<TradeItemRow item={xwing} selected onPress={onPress} />);

  const checkbox = getByRole('checkbox', { name: 'X-Wing, Sealed, worth about $85.00' });
  expect(checkbox.props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(checkbox);
  expect(onPress).toHaveBeenCalledTimes(1);
});
