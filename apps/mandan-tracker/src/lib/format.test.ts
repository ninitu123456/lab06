import { expect, it } from 'vitest';
import { describeMovement, formatDate, formatGoalDifference } from './format';

it('describes table movement in words', () => {
  expect([2, -1, 0].map(describeMovement)).toEqual(['Lên 2 bậc', 'Tụt 1 bậc', 'Giữ nguyên']);
});

it('formats goal difference with an explicit sign', () => {
  expect([3, 0, -17].map(formatGoalDifference)).toEqual(['+3', '0', '−17']);
});

it('formats ISO dates without shifting the day', () => {
  expect(formatDate('2026-12-13')).toBe('13/12/2026');
});
