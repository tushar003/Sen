# Test month: November 2026

This is the acceptance check from CLAUDE.md. Sen's totals must match the totals on this page, which were worked out by hand.

**Status: confirmed by the user on 18 December 2026.** These are the official expected answers. Change them only with the user's agreement.

The household is Agarwal Family. Its members are Tushar, Asha, and Maa, who has not joined yet. The same data is in `src/domain/__fixtures__/testMonth.ts`, and `src/domain/acceptance.test.ts` asserts the totals below.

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

## Entries that are not spending

| Date | Kind | Amount | Who | Effect |
|------|------|-------:|-----|--------|
| 1 Nov | ATM withdrawal | ₹10,000.00 | Asha | Adds to Asha's cash |
| 12 Nov | ATM withdrawal | ₹5,000.00 | Tushar | Adds to Tushar's cash |
| 15 Nov | Card bill payment | ₹24,310.00 | Tushar | None (the card expenses are already counted) |
| 16 Nov | Cash handed over | ₹2,000.00 | Tushar → Asha | Moves cash from Tushar's wallet to Asha's |
| 31 Oct | Groceries expense, UPI | ₹999.00 | Asha | October spending, so it is left out of November |

## Expected totals for November

**Month total: ₹92,551.00.** This leaves out the ATM withdrawals, the card bill, the cash handover and the October expense. Counting any of them would give a wrong total.

### By category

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

### By person (who paid)

| Person | Entries | Expense numbers | Total |
|--------|--------:|-----------------|------:|
| Tushar | 15 | 1, 4, 5, 7, 8, 9, 16, 17, 19, 22, 24, 25, 26, 29, 30 | ₹50,169.00 |
| Asha | 12 | 2, 3, 6, 11, 12, 13, 15, 20, 21, 23, 27, 28 | ₹41,313.00 |
| Maa | 3 | 10, 14, 18 | ₹1,069.00 |
| **Total** | **30** | | **₹92,551.00** |

### Cash wallets at the end of 30 November

A cash wallet is ATM withdrawals − cash expenses − cash handed over + cash received. Every wallet starts at ₹0.

| Person | ATM | Cash expenses | Handed over | Received | Balance |
|--------|----:|---------------|------------:|---------:|--------:|
| Tushar | ₹5,000.00 | ₹1,860.00 (80 + 640 + 640 + 500) | ₹2,000.00 | ₹0.00 | **₹1,140.00** |
| Asha | ₹10,000.00 | ₹7,985.50 (6,000 + 120 + 1,500 + 365.50) | ₹0.00 | ₹2,000.00 | **₹4,014.50** |
| Maa | ₹0.00 | ₹670.00 (250 + 420) | ₹0.00 | ₹0.00 | **−₹670.00** (shown in red) |

**Cross-check:** all ATM withdrawals − all cash expenses = ₹15,000.00 − ₹10,515.50 = ₹4,484.50. The three wallets add up to the same figure: ₹1,140.00 + ₹4,014.50 − ₹670.00 = ₹4,484.50.
