import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '@shared/theme/ThemeProvider';
import { Text } from './Text';
import { ReorderableList, moveItem } from './ReorderableList';

const rarities = ['Common', 'Rare', 'EX'];

function renderList(onReorder: jest.Mock) {
  return render(
    <ThemeProvider>
      <ReorderableList data={rarities} keyExtractor={r => r} itemLabel={r => r} onReorder={onReorder} renderItem={r => <Text>{r}</Text>} />
    </ThemeProvider>,
  );
}

test('moveItem moves one element and keeps the rest in order', () => {
  expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
  expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
});

test('screen-reader users can reorder via move up/down actions', async () => {
  const onReorder = jest.fn();
  const { getByLabelText } = await renderList(onReorder);

  const rare = getByLabelText('Rare, position 2 of 3');
  expect(rare.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['moveUp', 'moveDown']);

  await fireEvent(rare, 'accessibilityAction', { nativeEvent: { actionName: 'moveDown' } });
  expect(onReorder).toHaveBeenCalledWith(1, 2);
});

test('the first and last rows only offer moves that make sense', async () => {
  const { getByLabelText } = await renderList(jest.fn());

  expect(getByLabelText('Common, position 1 of 3').props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['moveDown']);
  expect(getByLabelText('EX, position 3 of 3').props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['moveUp']);
});
