import { categoriseRow, SUGGESTED_CATEGORIES } from './botCategory';
import { sharma } from './__fixtures__/senBot';
import type { Entry, Household } from './types';

const cat = (note: string, entries: Entry[] = [], h: Household = sharma) => categoriseRow(note, entries, h);

describe('categoriseRow', () => {
  test('the founder’s list', () => {
    expect(cat('Tickets')).toEqual({ cat: 'transport', guessed: true });
    expect(cat('Coffee')).toEqual({ cat: 'eatingout', guessed: false });
    expect(cat('Mandir')).toEqual({ cat: 'misc', guessed: true, suggestNew: { name: 'Donations', hidden: false } });
    expect(cat('Chap')).toEqual({ cat: 'eatingout', guessed: true });
    expect(cat('Dal')).toEqual({ cat: 'groceries', guessed: false });
  });

  test('a screenshot payee', () => {
    expect(cat('Atlas Visa Services')).toEqual({ cat: 'misc', guessed: true, suggestNew: { name: 'Travel', hidden: false } });
    expect(cat('Chemist')).toMatchObject({ suggestNew: { name: 'Health' } });
  });

  test('anything else is Misc, guessed', () => {
    expect(cat('Something odd')).toEqual({ cat: 'misc', guessed: true });
    expect(cat('')).toEqual({ cat: 'misc', guessed: true });
  });

  test('the family’s own past entry wins: Mandir → Donations', () => {
    const h: Household = { ...sharma, categories: [...sharma.categories, { id: 'don', name: 'Donations', hidden: false }] };
    const past: Entry = { id: 'p1', kind: 'expense', date: '2026-12-20', amount: 1100, cat: 'don', mode: 'cash', from: 'cash', by: 'rahul', note: 'Mandir', createdAt: 1 };
    expect(cat('Mandir', [past], h)).toEqual({ cat: 'don', guessed: false });
  });

  test('an existing Donations category is used as the guess, with no offer to make it', () => {
    const h: Household = { ...sharma, categories: [...sharma.categories, { id: 'don', name: 'Donations', hidden: false }] };
    expect(cat('Mandir', [], h)).toEqual({ cat: 'don', guessed: true });
  });

  test('a hidden category is never proposed', () => {
    const hidden = (name: string): Household => ({
      ...sharma,
      categories: [...sharma.categories.map((c) => (c.name === name ? { ...c, hidden: true } : c)), { id: 'don', name: 'Donations', hidden: name === 'Donations' }],
    });
    expect(cat('Tickets', [], hidden('Transport'))).toEqual({ cat: 'misc', guessed: true });
    expect(cat('Coffee', [], hidden('Eating out'))).toEqual({ cat: 'misc', guessed: true });
    expect(cat('Mandir', [], hidden('Donations'))).toEqual({ cat: 'misc', guessed: true, suggestNew: { name: 'Donations', hidden: true } });
  });

  test('suggested names live in one constant', () => {
    expect(SUGGESTED_CATEGORIES).toEqual(['Donations', 'Travel', 'Health']);
  });
});
