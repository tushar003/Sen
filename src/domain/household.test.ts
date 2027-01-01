import {
  addCategory,
  addMember,
  addWallet,
  closeWallet,
  MAX_OPEN_WALLETS,
  openWallets,
  renameWallet,
  createHousehold,
  DEFAULT_CATEGORY_NAMES,
  HouseholdError,
  MAX_MEMBERS,
  newHouseholdCode,
  regenerateCode,
  renameCategory,
  setCategoryHidden,
  visibleCategories,
} from './household';

const ids = () => {
  let n = 0;
  return () => `id${++n}`;
};

const make = (otherNames: string[] = ['Asha', 'Maa']) =>
  createHousehold({ householdName: ' Agarwal  Family ', myName: 'Tushar', otherNames }, ids(), () => 0.5);

describe('createHousehold', () => {
  test('creates the household with the creator as the joined first member', () => {
    const { household: h, me } = make();
    expect(h.name).toBe('Agarwal Family');
    expect(h.code).toBe('550000');
    expect(h.members).toEqual([
      { id: 'id1', name: 'Tushar', joined: true },
      { id: 'id2', name: 'Asha', joined: false },
      { id: 'id3', name: 'Maa', joined: false },
    ]);
    expect(me).toBe('id1');
    expect(h.categories.map((c) => c.name)).toEqual([...DEFAULT_CATEGORY_NAMES]);
    expect(h.categories.every((c) => !c.hidden)).toBe(true);
    expect(h.wallets).toEqual([
      { id: 'household', name: 'Household', kind: 'household', closed: false },
      { id: 'cash', name: 'Cash', kind: 'cash', closed: false },
    ]);
  });

  test('ignores blank member rows', () => {
    expect(make(['', '  ', 'Asha']).household.members).toHaveLength(2);
  });

  test(`allows ${MAX_MEMBERS} members and no more`, () => {
    expect(make(['A', 'B', 'C', 'D', 'E']).household.members).toHaveLength(MAX_MEMBERS);
    expect(() => make(['A', 'B', 'C', 'D', 'E', 'F'])).toThrow(HouseholdError);
  });

  test('rejects duplicate names, ignoring case', () => {
    expect(() => make(['tushar'])).toThrow('already a member called');
  });

  test('requires a household name and your name', () => {
    expect(() => createHousehold({ householdName: ' ', myName: 'T', otherNames: [] })).toThrow(HouseholdError);
    expect(() => createHousehold({ householdName: 'H', myName: '', otherNames: [] })).toThrow(HouseholdError);
  });
});

test('newHouseholdCode is always 6 digits', () => {
  expect(newHouseholdCode(() => 0)).toBe('100000');
  expect(newHouseholdCode(() => 0.9999999)).toBe('999999');
  for (let i = 0; i < 200; i++) expect(newHouseholdCode()).toMatch(/^\d{6}$/);
});

test('regenerateCode always changes the code', () => {
  const { household } = make();
  const next = regenerateCode(household, () => 0.5); // would repeat 550000
  expect(next.code).toMatch(/^\d{6}$/);
  expect(next.code).not.toBe(household.code);
});

describe('members', () => {
  test('addMember adds a not-yet-joined member', () => {
    const h = addMember(make().household, 'Dadi', () => 'new');
    expect(h.members.at(-1)).toEqual({ id: 'new', name: 'Dadi', joined: false });
  });

  test('addMember enforces the limit and unique names', () => {
    const full = make(['A', 'B', 'C', 'D', 'E']).household;
    expect(() => addMember(full, 'F')).toThrow('at most 6');
    expect(() => addMember(make().household, 'ASHA')).toThrow(HouseholdError);
  });
});

describe('categories', () => {
  const h = make().household;
  const groceries = h.categories[0];

  test('add a category', () => {
    const next = addCategory(h, 'Medical', () => 'med');
    expect(next.categories.at(-1)).toEqual({ id: 'med', name: 'Medical', hidden: false });
    expect(() => addCategory(h, 'groceries')).toThrow(HouseholdError);
  });

  test('rename keeps the id, so past expenses follow the new name', () => {
    const next = renameCategory(h, groceries.id, 'Kirana');
    expect(next.categories[0]).toEqual({ id: groceries.id, name: 'Kirana', hidden: false });
    expect(() => renameCategory(h, groceries.id, 'Rent')).toThrow(HouseholdError);
    expect(renameCategory(h, groceries.id, 'Groceries')).toBe(h);
  });

  test('hide and show; a hidden category is kept, never deleted', () => {
    const hidden = setCategoryHidden(h, groceries.id, true);
    expect(hidden.categories).toHaveLength(h.categories.length);
    expect(visibleCategories(hidden).map((c) => c.id)).not.toContain(groceries.id);
    expect(visibleCategories(setCategoryHidden(hidden, groceries.id, false))).toHaveLength(h.categories.length);
  });

  test('unknown category id is an error', () => {
    expect(() => setCategoryHidden(h, 'nope', true)).toThrow(HouseholdError);
  });

  test('functions do not mutate the household they are given', () => {
    const before = JSON.stringify(h);
    addCategory(h, 'X');
    renameCategory(h, groceries.id, 'Y');
    setCategoryHidden(h, groceries.id, true);
    addMember(h, 'Z');
    expect(JSON.stringify(h)).toBe(before);
  });
});

describe('wallets', () => {
  const h = make().household;

  test('add a reserved wallet', () => {
    const next = addWallet(h, ' Travel ', () => 'w1');
    expect(next.wallets[2]).toEqual({ id: 'w1', name: 'Travel', kind: 'reserved', closed: false });
  });

  test('names are unique among open wallets, ignoring case', () => {
    const withTravel = addWallet(h, 'Travel', () => 'w1');
    expect(() => addWallet(withTravel, 'travel')).toThrow('There is already a wallet called “travel”.');
    expect(() => addWallet(h, 'cash')).toThrow(HouseholdError);
    // A closed wallet's name can be used again.
    const closed = closeWallet(withTravel, 'w1', 0);
    expect(addWallet(closed, 'Travel', () => 'w2').wallets.map((w) => [w.id, w.closed])).toEqual([
      ['household', false],
      ['cash', false],
      ['w1', true],
      ['w2', false],
    ]);
  });

  test(`at most ${MAX_OPEN_WALLETS} reserved wallets open at once`, () => {
    let x = h;
    for (let i = 0; i < MAX_OPEN_WALLETS; i++) x = addWallet(x, `W${i}`, () => `w${i}`);
    expect(() => addWallet(x, 'One more')).toThrow(HouseholdError);
    expect(addWallet(closeWallet(x, 'w0', 0), 'One more', () => 'new').wallets).toHaveLength(MAX_OPEN_WALLETS + 3);
  });

  test('rename a reserved wallet; Household and Cash keep their names', () => {
    const withTravel = addWallet(h, 'Travel', () => 'w1');
    expect(renameWallet(withTravel, 'w1', 'Goa trip').wallets[2].name).toBe('Goa trip');
    expect(() => renameWallet(withTravel, 'household', 'Main')).toThrow('Household can’t be renamed.');
    expect(() => renameWallet(withTravel, 'w1', 'Cash')).toThrow(HouseholdError);
  });

  test('close only an empty reserved wallet; it stays in the list, closed', () => {
    const withTravel = addWallet(h, 'Travel', () => 'w1');
    expect(() => closeWallet(withTravel, 'w1', 500)).toThrow('Move the money out of Travel before closing it.');
    expect(() => closeWallet(withTravel, 'cash', 0)).toThrow('Cash can’t be closed.');
    const closed = closeWallet(withTravel, 'w1', 0);
    expect(closed.wallets[2].closed).toBe(true);
    expect(openWallets(closed).map((w) => w.id)).toEqual(['household', 'cash']);
    expect(() => renameWallet(closed, 'w1', 'X')).toThrow('That wallet is closed.');
  });
});
