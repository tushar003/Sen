import { possibleDuplicate } from './duplicates';
import type { Entry } from './types';

const exp = (date: string, amount = 48800): Entry => ({ id: date, kind: 'expense', date, amount, cat: 'eatingout', mode: 'upi', from: 'household', by: 'rahul', note: 'Coffee', createdAt: 1 });

describe('possibleDuplicate', () => {
  test('a spend of the same amount 2 days before is found; 3 days before is not', () => {
    expect(possibleDuplicate({ amount: 48800, date: '2027-01-02' }, [exp('2026-12-31')])).toMatchObject({ id: '2026-12-31' });
    expect(possibleDuplicate({ amount: 48800, date: '2027-01-02' }, [exp('2026-12-30')])).toBeNull();
    expect(possibleDuplicate({ amount: 48800, date: '2027-01-02' }, [exp('2027-01-04')])).not.toBeNull();
  });

  test('a different amount is not a match', () => {
    expect(possibleDuplicate({ amount: 48900, date: '2027-01-02' }, [exp('2027-01-02')])).toBeNull();
  });

  test('a row in the same card is found', () => {
    const rows = [{ amount: 13600, date: '2027-01-02', note: 'Dal' }];
    expect(possibleDuplicate({ amount: 13600, date: '2027-01-02' }, [], rows)).toBe(rows[0]);
  });

  test('money in and moves are ignored', () => {
    const entries: Entry[] = [
      { id: 'c', kind: 'contribution', date: '2027-01-02', amount: 48800, by: 'rahul', createdAt: 1 },
      { id: 'm', kind: 'move', date: '2027-01-02', amount: 48800, by: 'rahul', from: 'household', to: 'cash', createdAt: 2 },
    ];
    expect(possibleDuplicate({ amount: 48800, date: '2027-01-02' }, entries)).toBeNull();
  });
});
