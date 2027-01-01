# Test month: November 2026

This is the acceptance check from CLAUDE.md. Sen's totals must match the totals on this page, which were worked out by hand.

**Status: confirmed by the user on 1 January 2027** for the wallets redesign. The 30 expenses and the everyday spending totals are the ones first confirmed on 18 December 2026; every cash expense is paid from the shared Cash wallet and every other one from Household. These are the official expected answers. Change them only with the user's agreement.

The household is Agarwal Family. Its members are Tushar, Asha, and Maa, who has not joined yet. Its wallets are Household, Cash and Travel. The same data is in `src/domain/__fixtures__/testMonth.ts`, and `src/domain/acceptance.test.ts` asserts the totals below.

## The 30 expenses

| # | Date | Category | Amount | Mode | Paid by | Note |
|--:|------|----------|-------:|------|---------|------|
| 1 | 1 Nov | Rent | ₹35,000.00 | Bank | Tushar | Flat rent |
| 2 | 1 Nov | House help | ₹6,000.00 | Cash | Asha | Cook salary |
| 3 | 2 Nov | Groceries | ₹2,840.50 | UPI | Asha | BigBasket |
| 4 | 3 Nov | Transport | ₹80.00 | Cash | Tushar | Auto |
| 5 | 4 Nov | Utilities | ₹1,920.00 | UPI | Tushar | Electricity |
| 6 | 5 Nov | School fees | ₹18,000.00 | Bank | Asha | Term fees |
| 7 | 6 Nov | Eating out | ₹1,450.00 | Card | Tushar | Dinner out |
| 8 | 7 Nov | Gym | ₹2,500.00 | Card | Tushar | Gym membership |
| 9 | 8 Nov | Groceries | ₹640.00 | Cash | Tushar | Vegetables |
| 10 | 9 Nov | Utilities | ₹399.00 | UPI | Maa | Mobile recharge |
| 11 | 10 Nov | Clothes | ₹3,299.00 | Card | Asha | Winter jacket |
| 12 | 11 Nov | Transport | ₹120.00 | Cash | Asha | Auto |
| 13 | 12 Nov | Shopping | ₹1,199.00 | UPI | Asha | Amazon |
| 14 | 13 Nov | Misc | ₹250.00 | Cash | Maa | Temple donation |
| 15 | 14 Nov | Groceries | ₹1,235.75 | UPI | Asha | Zepto |
| 16 | 15 Nov | Eating out | ₹860.00 | UPI | Tushar | Swiggy |
| 17 | 16 Nov | Utilities | ₹1,180.00 | UPI | Tushar | Broadband |
| 18 | 17 Nov | Groceries | ₹420.00 | Cash | Maa | Milk |
| 19 | 18 Nov | Transport | ₹450.00 | Card | Tushar | Uber |
| 20 | 19 Nov | Shopping | ₹2,349.00 | Card | Asha | Kitchen items |
| 21 | 20 Nov | House help | ₹1,500.00 | Cash | Asha | Cleaner |
| 22 | 21 Nov | Eating out | ₹640.00 | Cash | Tushar | Chaat |
| 23 | 22 Nov | Groceries | ₹3,105.25 | Card | Asha | DMart |
| 24 | 23 Nov | Misc | ₹99.00 | UPI | Tushar | App subscription |
| 25 | 24 Nov | Transport | ₹1,800.00 | UPI | Tushar | Petrol |
| 26 | 25 Nov | Utilities | ₹750.00 | Bank | Tushar | Water bill |
| 27 | 26 Nov | Clothes | ₹1,299.00 | UPI | Asha | School uniform |
| 28 | 27 Nov | Groceries | ₹365.50 | Cash | Asha | Fruits |
| 29 | 28 Nov | Eating out | ₹2,300.00 | Card | Tushar | Birthday dinner |
| 30 | 30 Nov | Misc | ₹500.00 | Cash | Tushar | Courier |

## October 2026 (the month before)

| Date | Entry | Amount | Who | Wallet |
|------|-------|-------:|-----|--------|
| 1 Oct | Contribution | ₹50,000.00 | Tushar | Into Household |
| 31 Oct | Groceries expense, UPI | ₹999.00 | Asha | From Household |

October closes with **Household ₹49,001.00** and Cash ₹0.00. November opens with those amounts. October had ₹50,000.00 available and ₹49,001.00 left, which is 98%, so green.

## November entries that are not spending

| Date | Entry | Amount | Who | Effect |
|------|-------|-------:|-----|--------|
| 1 Nov | Contribution | ₹70,000.00 | Tushar | Into Household |
| 1 Nov | Contribution | ₹30,000.00 | Asha | Into Household |
| 1 Nov | ATM withdrawal | ₹10,000.00 | Asha | Household → Cash |
| 12 Nov | ATM withdrawal | ₹5,000.00 | Tushar | Household → Cash |
| 15 Nov | Move | ₹20,000.00 | Tushar | Household → Travel ("For the Jaipur trip") |
| 25 Nov | Move | ₹3,000.00 | Asha | Travel → Household ("Left over from the trip") |
| 29 Nov | Cash deposit | ₹1,000.00 | Asha | Cash → Household |

## November spending from Travel

| Date | Category | Amount | Mode | Paid by | Note |
|------|----------|-------:|------|---------|------|
| 18 Nov | Transport | ₹6,500.00 | Card | Tushar | Train tickets to Jaipur |

This is kept out of "Spent this month" and out of the average, but it is in the report as the lighter part of the bar and in the pie chart.

## Expected totals for November

**Spent this month (Household and Cash): ₹92,551.00.** The same as the confirmed month. Contributions, ATM withdrawals, moves and the October expense are not counted, and neither is the ₹6,500.00 Travel expense. **All spending, Travel included: ₹99,051.00.**

### Everyday spending by category

| Category | Entries | Sum | Total |
|----------|--------:|-----|------:|
| Rent | 1 | 35,000 | ₹35,000.00 |
| School fees | 1 | 18,000 | ₹18,000.00 |
| Groceries | 6 | 2,840.50 + 640 + 1,235.75 + 420 + 3,105.25 + 365.50 | ₹8,607.00 |
| House help | 2 | 6,000 + 1,500 | ₹7,500.00 |
| Eating out | 4 | 1,450 + 860 + 640 + 2,300 | ₹5,250.00 |
| Clothes | 2 | 3,299 + 1,299 | ₹4,598.00 |
| Utilities | 4 | 1,920 + 399 + 1,180 + 750 | ₹4,249.00 |
| Shopping | 2 | 1,199 + 2,349 | ₹3,548.00 |
| Gym | 1 | 2,500 | ₹2,500.00 |
| Transport | 4 | 80 + 120 + 450 + 1,800 | ₹2,450.00 |
| Misc | 3 | 250 + 99 + 500 | ₹849.00 |
| **Total** | **30** | | **₹92,551.00** |

In the pie chart (all spending), Transport is ₹2,450.00 + ₹6,500.00 = **₹8,950.00** from 5 entries, which puts it third after Rent and School fees. The pie adds up to ₹99,051.00.

### Everyday spending by person (who paid)

| Person | Entries | Expense numbers | Total |
|--------|--------:|-----------------|------:|
| Tushar | 15 | 1, 4, 5, 7, 8, 9, 16, 17, 19, 22, 24, 25, 26, 29, 30 | ₹50,169.00 |
| Asha | 12 | 2, 3, 6, 11, 12, 13, 15, 20, 21, 23, 27, 28 | ₹41,313.00 |
| Maa | 3 | 10, 14, 18 | ₹1,069.00 |
| **Total** | **30** | | **₹92,551.00** |

### Contributions

Tushar ₹70,000.00 and Asha ₹30,000.00: **₹1,00,000.00**.

### Cash expenses

Expenses 2, 4, 9, 12, 14, 18, 21, 22, 28 and 30: 6,000 + 80 + 640 + 120 + 250 + 420 + 1,500 + 640 + 365.50 + 500 = **₹10,515.50**. The other 20 expenses were paid from Household: ₹92,551.00 − ₹10,515.50 = **₹82,035.50**.

### November closing statement

| Wallet | Opening | Contributed | Spent | Moved in | Moved out | **Closing** |
|--------|--------:|------------:|------:|---------:|----------:|------------:|
| Household | ₹49,001.00 | ₹1,00,000.00 | ₹82,035.50 | ₹4,000.00 (3,000 from Travel + 1,000 from Cash) | ₹35,000.00 (20,000 to Travel + 15,000 to Cash) | **₹35,965.50** |
| Cash | ₹0.00 | | ₹10,515.50 | ₹15,000.00 (from Household) | ₹1,000.00 (to Household) | **₹3,484.50** |
| Travel | ₹0.00 | | ₹6,500.00 | ₹20,000.00 (from Household) | ₹3,000.00 (to Household) | **₹10,500.00** |

Household: 49,001 + 1,00,000 − 82,035.50 + 4,000 − 35,000 = 35,965.50.
Cash: 0 + 15,000 − 10,515.50 − 1,000 = 3,484.50.
Travel: 0 + 20,000 − 6,500 − 3,000 = 10,500.

### Remaining and its colour

- **Available this month** = opening (Household + Cash) + contributions + money moved back from reserved wallets = 49,001 + 1,00,000 + 3,000 = **₹1,52,001.00**. ATM withdrawals and the cash deposit only move money between Household and Cash, so they don't change it.
- **Remaining** = Household + Cash at the end of the month = 35,965.50 + 3,484.50 = **₹39,450.00**.
- **Cross-check:** available − everyday spending − money moved into Travel = 1,52,001 − 92,551 − 20,000 = ₹39,450.00.
- 39,450 ÷ 1,52,001 = **26.0% left, so amber** (amber at 40% or less, red at 20% or less).
- **Reserved, shown separately:** Travel ₹10,500.00.

### Report bars

| Bar | Everyday | Reserved (lighter) |
|-----|---------:|-------------------:|
| October | ₹999.00 | ₹0.00 |
| November | ₹92,551.00 | ₹6,500.00 |
| 1 November | ₹41,000.00 (Rent 35,000 + Cook 6,000) | ₹0.00 |
| 18 November | ₹450.00 (Uber) | ₹6,500.00 (train tickets) |

- **Monthly average** (only months from the household's first entry count, so October and November): (999 + 92,551) ÷ 2 = **₹46,775.00**.
- **Daily average for November** (everyday): 92,551 ÷ 30 = 3,085.033…, rounded to the paisa: **₹3,085.03**.
