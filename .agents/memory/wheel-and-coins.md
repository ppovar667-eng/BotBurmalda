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

**How to apply:** do not invent history from aggregate totals. The user said no documentation is available and asked to proceed without it. The chosen constrained implementation records increases between server observations, using the earlier observation as the conservative lower time bound. Historical totals establish a baseline only; a recent first-deposit date may establish a conservative initial window. Sparse observations can therefore shorten or deny eligibility rather than grant access on unproven dates. Explain this limitation; do not describe the observation log as an exact provider transaction history.

For USD-denominated provider aggregates, use the official CBR USD/RUB rate at confirmation, not the fixed customer-facing tariff amounts as an exchange rate. Interpret one spin per day as at least 24 hours between spins across devices, with at most three spins per access grant. Rechecking or upgrading a multiplier must not reset that cooldown; consumed deposit evidence cannot renew access without new qualifying top-ups.

**Why:** provider dates are incomplete, arbitrary ruble conversions would misclassify deposit thresholds, and a new device or repeated check must not create additional awards.

**How to apply:** keep eligibility and awards server-authoritative; leave old browser-only game points separate rather than importing an untrusted balance. Do not extend access past the conservative three-day window merely because the user checks again.
