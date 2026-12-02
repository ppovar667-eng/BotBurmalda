---
name: Wheel and coin rules
description: User-requested wheel access and coin exchange business rules, separate from signal access.
---

The user requested one wheel spin per day, with access to spin for three consecutive days for users whose deposits in the last three days total at least 5,000 rubles. At 20,000 rubles, use the same wheel with prizes multiplied by four; at 50,000 rubles, multiply prizes by ten. The user explicitly chose verification through the deposit-history API, not manual administrator confirmation, and a fixed three-day access grant, not a rolling eligibility check each day.

The user also requested a separate currency called «Монеты», a displayed balance, and exchange into real money at 1,000 coins = 5,000 rubles, with no exchange below 1,000 coins. Do not treat this request as permission to trust browser-stored game points as cash-redeemable balances.

**Why:** these are the user's explicit business requirements, separate from the existing USD-based signal access rules.

**How to apply:** implement fixed three-day access after a qualifying deposit-history check, with one spin per day. Use verified dated deposit records and a defined ruble conversion method, never the current trading balance or lifetime deposit totals. Confirm the source of redeemable coins and payout handling before enabling real-money redemption.

The existing partner user-info endpoint returned HTTP 200 during inspection but exposed lifetime deposit aggregates and the first-deposit date, not a list of dated deposits. This does not establish that the provider has no separate history endpoint.

**Why:** lifetime totals cannot prove the amount deposited in the last three days.

**How to apply:** obtain documented deposit history or an explicitly approved administrator confirmation flow; do not invent history from the aggregate totals.
