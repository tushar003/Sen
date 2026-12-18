import type { Category, Household, Member } from './types';

export const MAX_MEMBERS = 6;

export const DEFAULT_CATEGORY_NAMES = [
  'Groceries', 'Rent', 'House help', 'Utilities', 'School fees', 'Shopping',
  'Clothes', 'Eating out', 'Transport', 'Gym', 'Misc',
] as const;

/** A user-facing problem with what was entered, e.g. a duplicate name. */
export class HouseholdError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HouseholdError';
  }
}

export type IdMaker = () => string;

export const newId: IdMaker = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** A 6-digit join code, 100000–999999. */
export function newHouseholdCode(random: () => number = Math.random): string {
  return String(100000 + Math.floor(random() * 900000));
}

function cleanName(raw: string, what: string): string {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (!name) throw new HouseholdError(`${what} can’t be empty.`);
  if (name.length > 40) throw new HouseholdError(`${what} is too long (40 characters at most).`);
  return name;
}

function assertUnique(names: readonly string[], name: string, what: string): void {
  const key = name.toLocaleLowerCase();
  if (names.some((n) => n.toLocaleLowerCase() === key)) {
    throw new HouseholdError(`There is already a ${what} called “${name}”.`);
  }
}

export interface CreateHouseholdInput {
  householdName: string;
  myName: string;
  /** Other members' names; blank ones are ignored. */
  otherNames: readonly string[];
}

/** Create a household. Returns it with the id of the creator's member. */
export function createHousehold(
  input: CreateHouseholdInput,
  makeId: IdMaker = newId,
  random: () => number = Math.random,
): { household: Household; me: string } {
  const name = cleanName(input.householdName, 'Household name');
  const myName = cleanName(input.myName, 'Your name');
  const others = input.otherNames.filter((n) => n.trim() !== '').map((n) => cleanName(n, 'Member name'));

  const names: string[] = [myName];
  for (const n of others) {
    assertUnique(names, n, 'member');
    names.push(n);
  }
  if (names.length > MAX_MEMBERS) {
    throw new HouseholdError(`A household can have at most ${MAX_MEMBERS} members.`);
  }

  const members: Member[] = names.map((n, i) => ({ id: makeId(), name: n, joined: i === 0 }));
  const categories: Category[] = DEFAULT_CATEGORY_NAMES.map((n) => ({ id: makeId(), name: n, hidden: false }));
  return {
    household: { name, code: newHouseholdCode(random), members, categories },
    me: members[0].id,
  };
}

export function addMember(h: Household, rawName: string, makeId: IdMaker = newId): Household {
  const name = cleanName(rawName, 'Member name');
  if (h.members.length >= MAX_MEMBERS) {
    throw new HouseholdError(`A household can have at most ${MAX_MEMBERS} members.`);
  }
  assertUnique(h.members.map((m) => m.name), name, 'member');
  return { ...h, members: [...h.members, { id: makeId(), name, joined: false }] };
}

export function addCategory(h: Household, rawName: string, makeId: IdMaker = newId): Household {
  const name = cleanName(rawName, 'Category name');
  assertUnique(h.categories.map((c) => c.name), name, 'category');
  return { ...h, categories: [...h.categories, { id: makeId(), name, hidden: false }] };
}

function findCategory(h: Household, id: string): Category {
  const c = h.categories.find((x) => x.id === id);
  if (!c) throw new HouseholdError('That category no longer exists.');
  return c;
}

export function renameCategory(h: Household, id: string, rawName: string): Household {
  const current = findCategory(h, id);
  const name = cleanName(rawName, 'Category name');
  if (name === current.name) return h;
  assertUnique(h.categories.filter((c) => c.id !== id).map((c) => c.name), name, 'category');
  return { ...h, categories: h.categories.map((c) => (c.id === id ? { ...c, name } : c)) };
}

/** Hide or show a category. Hidden categories keep their past expenses; they are never deleted. */
export function setCategoryHidden(h: Household, id: string, hidden: boolean): Household {
  findCategory(h, id);
  return { ...h, categories: h.categories.map((c) => (c.id === id ? { ...c, hidden } : c)) };
}

/** Categories offered when adding an expense. */
export function visibleCategories(h: Household): Category[] {
  return h.categories.filter((c) => !c.hidden);
}

/** A fresh code, e.g. after a member leaves. */
export function regenerateCode(h: Household, random: () => number = Math.random): Household {
  let code = newHouseholdCode(random);
  // Guarantee it differs from the old one.
  while (code === h.code) code = newHouseholdCode();
  return { ...h, code };
}
