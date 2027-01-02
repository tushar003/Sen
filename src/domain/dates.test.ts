import { addDays, addMonths, dateLabel, daysBetween, isISODate, monthKey, monthLabel, parseDateText, todayIST } from './dates';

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

test('addDays crosses months and years', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});

test('dateLabel', () => {
  const today = '2026-12-18';
  expect(dateLabel('2026-12-18', today)).toBe('Today');
  expect(dateLabel('2026-12-17', today)).toBe('Yesterday');
  expect(dateLabel('2026-11-05', today)).toBe('5 Nov');
  expect(dateLabel('2025-11-05', today)).toBe('5 Nov 2025');
  expect(dateLabel('2026-12-31', '2027-01-01')).toBe('Yesterday');
});

test('daysBetween counts whole days, across months', () => {
  expect(daysBetween('2026-11-21', '2026-11-30')).toBe(9);
  expect(daysBetween('2026-11-30', '2026-11-30')).toBe(0);
  expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
});

describe('parseDateText', () => {
  const T = '2027-01-02';
  test.each([
    ['today', T],
    ['Yesterday', '2027-01-01'],
    ['31 Dec', '2026-12-31'],
    ['Dec 31', '2026-12-31'],
    ['31 December 2025', '2025-12-31'],
    ['26 Dec, 12:14 PM', '2026-12-26'],
    ['2 Jan', '2027-01-02'],
    ['3 Jan', '2026-01-03'],
    ['31/12', '2026-12-31'],
    ['31-12-2026', '2026-12-31'],
    ['2026-12-31', '2026-12-31'],
  ])('%s → %s', (text, iso) => {
    expect(parseDateText(text, T)).toBe(iso);
  });
  test.each(['Coffee 488', 'Dal 36', '31 Foo', '32 Dec', 'hello'])('%s is not a date', (text) => {
    expect(parseDateText(text, T)).toBeNull();
  });
});
