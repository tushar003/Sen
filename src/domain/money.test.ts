import { formatCompactINR, formatINR, MAX_PAISE, paiseToInput, parsePaise, sanitizeAmountInput, sumPaise } from './money';

describe('parsePaise', () => {
  test.each([
    ['1250', 125000],
    ['12.50', 1250],
    ['12.5', 1250],
    ['12.', 1200],
    ['.5', 50],
    ['0.05', 5],
    ['0', 0],
    ['1,00,000', 10000000],
    ['₹2,840.50', 284050],
    [' 80 ', 8000],
    ['0.1', 10], // a float would make 0.1 * 100 = 10.000000000000002
    ['1.15', 115], // and 1.15 * 100 = 114.99999999999999
    ['99,99,99,999.99', MAX_PAISE],
  ])('%p → %p paise', (input, expected) => {
    expect(parsePaise(input)).toBe(expected);
  });

  test.each(['', '.', 'abc', '12.345', '-5', '1.2.3', '1e3', '₹', '12 rupees', '100000000000'])(
    'rejects %p',
    (input) => {
      expect(parsePaise(input)).toBeNull();
    },
  );

  test('always returns an integer', () => {
    for (let i = 0; i < 1000; i++) {
      const s = `${i}.${String(i % 100).padStart(2, '0')}`;
      expect(Number.isInteger(parsePaise(s))).toBe(true);
    }
  });
});

describe('formatINR', () => {
  test.each([
    [0, '₹0.00'],
    [5, '₹0.05'],
    [1250, '₹12.50'],
    [8000, '₹80.00'],
    [125000, '₹1,250.00'],
    [284050, '₹2,840.50'],
    [10000000, '₹1,00,000.00'],
    [123456799, '₹12,34,567.99'],
    [1234567899, '₹1,23,45,678.99'],
    [-67000, '−₹670.00'],
  ])('%p paise → %p', (paise, expected) => {
    expect(formatINR(paise)).toBe(expected);
  });

  test('rejects non-integer amounts', () => {
    expect(() => formatINR(12.5)).toThrow(RangeError);
  });

  test('round-trips with parsePaise', () => {
    for (const p of [0, 1, 99, 100, 101, 999999, 10000000, MAX_PAISE]) {
      expect(parsePaise(formatINR(p))).toBe(p);
    }
  });
});

test('sumPaise adds amounts', () => {
  expect(sumPaise([])).toBe(0);
  expect(sumPaise([{ amount: 10 }, { amount: 20 }, { amount: -5 }])).toBe(25);
});

describe('sanitizeAmountInput', () => {
  test.each([
    ['1250', '1250'],
    ['12.505', '12.50'],
    ['1.2.3', '1.23'],
    ['₹ 1,250', '1250'],
    ['abc', ''],
    ['.', '.'],
    ['123456789', '12345678'],
    ['123456789.99', '12345678.99'],
  ])('%p → %p', (raw, expected) => {
    expect(sanitizeAmountInput(raw)).toBe(expected);
  });
});

test('paiseToInput', () => {
  expect(paiseToInput(284050)).toBe('2840.50');
  expect(paiseToInput(125000)).toBe('1250');
  expect(paiseToInput(5)).toBe('0.05');
  for (const p of [1, 50, 99, 100, 284050, 999999999]) expect(parsePaise(paiseToInput(p))).toBe(p);
});

test('formatCompactINR shortens for chart labels, the Indian way', () => {
  expect(formatCompactINR(0)).toBe('₹0');
  expect(formatCompactINR(850_00)).toBe('₹850');
  expect(formatCompactINR(3085_03)).toBe('₹3.1k');
  expect(formatCompactINR(92551_00)).toBe('₹92.6k');
  expect(formatCompactINR(1_00_000_00)).toBe('₹1L');
  expect(formatCompactINR(1_52_001_00)).toBe('₹1.5L');
  expect(formatCompactINR(2_10_00_000_00)).toBe('₹2.1Cr');
  expect(formatCompactINR(-3000_00)).toBe('−₹3k');
});
