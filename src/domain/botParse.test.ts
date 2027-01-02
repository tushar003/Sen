import { paiseToInput } from './money';
import { MAX_LIST_ITEMS, parseSpendList } from './botParse';
import { FOUNDER_LIST, SEN_TODAY } from './__fixtures__/senBot';

const one = (text: string) => {
  const r = parseSpendList(text, SEN_TODAY);
  expect(r.rows).toHaveLength(1);
  return r.rows[0];
};

describe('parseSpendList', () => {
  test('the founder’s list: 5 spends, ₹904.00 in all', () => {
    const r = parseSpendList(FOUNDER_LIST, SEN_TODAY);
    expect(r.rows.map((x) => [x.note, x.amount])).toEqual([
      ['Tickets', 8000],
      ['Coffee', 48800],
      ['Mandir', 1000],
      ['Chap', 19000],
      ['Dal', 13600],
    ]);
    expect(r.rows.reduce((t, x) => t + (x.amount ?? 0), 0)).toBe(90400);
    expect(r.unread).toEqual([]);
    expect(r.date).toBeUndefined();
  });

  test.each([
    ['Coffee 488', 'Coffee', 48800],
    ['488 coffee', 'Coffee', 48800],
    ['Chap-190', 'Chap', 19000],
    ['dal ₹136', 'Dal', 13600],
    ['Rs. 136 dal', 'Dal', 13600],
    ['rs 136 dal', 'Dal', 13600],
    ['INR 136 dal', 'Dal', 13600],
    ['Maid 5k', 'Maid', 500000],
    ['Tailor 1.5k', 'Tailor', 150000],
    ['Rent 1,25,000', 'Rent', 12500000],
    ['Rent 125,000', 'Rent', 12500000],
    ['Chai 12.50', 'Chai', 1250],
    ['• Milk 60', 'Milk', 6000],
    ['1. Milk 60', 'Milk', 6000],
    ['Petrol: 500', 'Petrol', 50000],
  ])('%s → %s %i paise', (text, note, amount) => {
    const row = one(text);
    expect(row.note).toBe(note);
    expect(row.amount).toBe(amount);
  });

  test('a comma splits items unless it is digit grouping', () => {
    const r = parseSpendList('coffee 488, dal 136', SEN_TODAY);
    expect(r.rows.map((x) => [x.note, x.amount])).toEqual([
      ['Coffee', 48800],
      ['Dal', 13600],
    ]);
  });

  test('blank lines are ignored', () => {
    expect(parseSpendList('\n\nCoffee 488\n\n   \nDal 136\n', SEN_TODAY).rows).toHaveLength(2);
  });

  test('two numbers on a line: no amount, both offered as choices', () => {
    const row = one('2 chai 40');
    expect(row.amount).toBeNull();
    expect(row.amountChoices).toEqual([200, 4000]);
    expect(row.note).toBe('Chai');
  });

  test('a line with no amount is unread', () => {
    const r = parseSpendList('milk\nDal 136', SEN_TODAY);
    expect(r.unread).toEqual(['milk']);
    expect(r.rows).toHaveLength(1);
  });

  test('mode words set the mode and leave the note', () => {
    const row = one('Sabzi 450 cash');
    expect(row).toMatchObject({ note: 'Sabzi', amount: 45000, mode: 'cash' });
    expect(one('Swiggy 300 gpay').mode).toBe('upi');
    expect(one('Shirt 900 card').mode).toBe('card');
  });

  test('"yesterday" in a line dates that spend', () => {
    const r = parseSpendList('Auto 120 yesterday\nDal 136', SEN_TODAY);
    expect(r.rows[0]).toMatchObject({ note: 'Auto', amount: 12000, date: '2027-01-01' });
    expect(r.rows[1].date).toBeUndefined();
  });

  test('a first line that is only a date sets the card’s date', () => {
    expect(parseSpendList('Yesterday\nCoffee 488', SEN_TODAY)).toMatchObject({ date: '2027-01-01', rows: [{ note: 'Coffee' }] });
    expect(parseSpendList('31 Dec\nCoffee 488', SEN_TODAY).date).toBe('2026-12-31');
    expect(parseSpendList('Dec 31:\nCoffee 488', SEN_TODAY).date).toBe('2026-12-31');
  });

  test(`more than ${MAX_LIST_ITEMS} spends is refused`, () => {
    const lines = Array.from({ length: 31 }, (_, i) => `Item ${i + 1} - 10`).join('\n');
    expect(parseSpendList(lines, SEN_TODAY)).toMatchObject({ tooMany: true, rows: [] });
    const thirty = Array.from({ length: 30 }, (_, i) => `Item - ${i + 1}0`).join('\n');
    expect(parseSpendList(thirty, SEN_TODAY).rows).toHaveLength(30);
  });

  test('numbers inside words are not amounts', () => {
    expect(one('7up 20').amount).toBe(2000);
  });

  test('the note is capped at 200 characters', () => {
    expect(one(`${'x'.repeat(300)} 50`).note).toHaveLength(200);
  });

  test('property: any amount written as the form writes it reads back exactly', () => {
    let seed = 12345;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 500; i++) {
      const paise = 1 + Math.floor(rand() * 9_99_99_999_99);
      expect(one(`Thing ${paiseToInput(paise)}`).amount).toBe(paise);
    }
  });
});
