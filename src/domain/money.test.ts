import { formatINR, MAX_PAISE, parsePaise, sumPaise } from './money';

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
