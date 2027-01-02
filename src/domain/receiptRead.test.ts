import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanPayee, toProposal, wordsToPaise } from './receiptRead';
import { atlasReading, SEN_TODAY } from './__fixtures__/senBot';

const read = (over: Partial<typeof atlasReading> = {}) => toProposal({ ...atlasReading, ...over }, SEN_TODAY);

describe('toProposal', () => {
  test('the Atlas Visa Services look-alike: ₹15,600 with matching words, no check', () => {
    expect(read()).toEqual({
      kind: 'payment',
      amount: 1560000,
      amountCheck: false,
      payee: 'Atlas Visa Services',
      date: '2026-12-24',
      dateCheck: false,
      mode: 'upi',
      modeCheck: false,
    });
  });

  test('words that disagree with the digits → check', () => {
    expect(read({ amountWords: 'Sixteen Thousand Five Hundred Rupees' })).toMatchObject({ amount: 1560000, amountCheck: true });
  });

  test('more than one amount on screen → check', () => {
    expect(read({ amountCount: 2 })).toMatchObject({ amountCheck: true });
  });

  test('a date with no year is the latest one not after today', () => {
    expect(read({ dateText: '26 Dec, 12:14 PM' })).toMatchObject({ date: '2026-12-26' });
    expect(read({ dateText: '02 Jan 2027, 9:00 am' })).toMatchObject({ date: '2027-01-02' });
    expect(read({ dateText: null })).toMatchObject({ date: SEN_TODAY, dateCheck: true });
  });

  test('failed, pending, received, not a payment and several payments', () => {
    expect(read({ status: 'failed' })).toEqual({ kind: 'failed' });
    expect(read({ status: 'pending' })).toEqual({ kind: 'pending' });
    expect(read({ direction: 'received' })).toEqual({ kind: 'received' });
    expect(read({ status: 'not_a_payment' })).toEqual({ kind: 'not_payment' });
    expect(read({ paymentCount: 3 })).toEqual({ kind: 'multiple' });
  });

  test('no readable amount → no_amount, keeping the payee and date', () => {
    expect(read({ amountDigits: null })).toMatchObject({ kind: 'no_amount', payee: 'Atlas Visa Services', date: '2026-12-24' });
    expect(read({ amountDigits: 'fifteen' })).toMatchObject({ kind: 'no_amount' });
  });

  test('mode: UPI id or UPI → upi; card → card; otherwise upi with a check', () => {
    expect(read({ method: 'card', upiId: null })).toMatchObject({ mode: 'card', modeCheck: false });
    expect(read({ method: 'unknown', upiId: null })).toMatchObject({ mode: 'upi', modeCheck: true });
    expect(read({ method: 'unknown' })).toMatchObject({ mode: 'upi', modeCheck: false });
  });

  test('anything that isn’t an object is unreadable', () => {
    expect(toProposal('nope', SEN_TODAY)).toEqual({ kind: 'unreadable' });
    expect(toProposal({ status: 'maybe' }, SEN_TODAY)).toEqual({ kind: 'unreadable' });
  });

  test('the payer’s name and account never come out', () => {
    const out = JSON.stringify(toProposal({ ...atlasReading, payerName: 'Someone Madeup', account: 'XX0000' }, SEN_TODAY));
    expect(out).not.toMatch(/Someone|XX0000|exampleupi/);
  });
});

describe('wordsToPaise', () => {
  test.each([
    ['Fifteen Thousand Six Hundred Rupees Only', 1560000],
    ['Twelve Thousand Four Hundred Seventy Five Rupees', 1247500],
    ['One Lakh Twenty-Five Thousand Rupees', 12500000],
    ['Two Crore Rupees', 2000000000],
    ['Ninety Nine Rupees and Fifty Paise', 9950],
    ['Fifty Paise', 50],
  ])('%s → %i', (text, paise) => {
    expect(wordsToPaise(text)).toBe(paise);
  });
  test('unknown words → null', () => {
    expect(wordsToPaise('Lots of money')).toBeNull();
  });
});

describe('cleanPayee', () => {
  test.each([
    ['Atlas Visa Services Privat…', 'Atlas Visa Services'],
    ['ATLAS VISA SERVICES PRIVATE LIMITED', 'Atlas Visa Services'],
    ['Irctc Travel Desk Pvt Ltd', 'IRCTC Travel Desk'],
    ['green leaf grocers', 'Green Leaf Grocers'],
  ])('%s → %s', (raw, clean) => {
    expect(cleanPayee(raw)).toBe(clean);
  });
  test('at most 40 characters', () => {
    expect(cleanPayee('A'.repeat(60)).length).toBeLessThanOrEqual(40);
  });
});

test('no bot fixture or test contains real-looking payment details', () => {
  const files = [
    join(__dirname, '__fixtures__', 'senBot.ts'),
    ...readdirSync(__dirname).filter((f) => /^(bot|receipt|duplicates)/.test(f)).map((f) => join(__dirname, f)),
  ];
  // Spelled in pieces so this file itself doesn't contain them.
  const banned = ['Pay' + 'tm', 'S' + 'BI', 'State ' + 'Bank', 'vfsglobal' + '@'];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const word of banned) expect({ file: f, found: text.includes(word) }).toEqual({ file: f, found: false });
  }
});
