import { addMonths, isISODate, monthKey, monthLabel, todayIST } from './dates';

describe('todayIST', () => {
  test('31 Dec 23:59 IST is still December', () => {
    // 23:59 IST = 18:29 UTC
    expect(todayIST(new Date('2026-12-31T18:29:59Z'))).toBe('2026-12-31');
  });

  test('00:00 IST on 1 Jan is the new month and year', () => {
    expect(todayIST(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01');
  });

  test('early morning IST is already the next day in India while still the previous day in UTC', () => {
    expect(todayIST(new Date('2026-11-30T20:00:00Z'))).toBe('2026-12-01');
  });
});

test('monthKey', () => {
  expect(monthKey('2026-11-30')).toBe('2026-11');
});

test.each([
  ['2026-11', 1, '2026-12'],
  ['2026-12', 1, '2027-01'],
  ['2027-01', -1, '2026-12'],
  ['2026-03', -15, '2024-12'],
  ['2026-03', 0, '2026-03'],
])('addMonths(%p, %p) → %p', (m, n, expected) => {
  expect(addMonths(m, n)).toBe(expected);
});

test('monthLabel', () => {
  expect(monthLabel('2026-11')).toBe('November 2026');
  expect(monthLabel('2027-01')).toBe('January 2027');
});

test('isISODate', () => {
  expect(isISODate('2026-02-28')).toBe(true);
  expect(isISODate('2024-02-29')).toBe(true);
  expect(isISODate('2026-02-29')).toBe(false);
  expect(isISODate('2026-13-01')).toBe(false);
  expect(isISODate('26-1-1')).toBe(false);
});
