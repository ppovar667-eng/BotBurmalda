---
name: Wheel and coin rules
description: User-requested wheel access and coin exchange business rules, separate from signal access.
---

The user requested one wheel spin per day, with access to spin for three consecutive days for users whose deposits in the last three days total at least 5,000 rubles. The user chose a fixed three-day access grant, not a rolling eligibility check each day. The latest request replaces the old random rewards and ×4/×10 multipliers with exact fixed amounts: first access period 500/0/100 coins, second period after qualifying new deposits 100/0/0, all subsequent periods zero. The user explicitly confirmed no multipliers.

The user accepted a compact readable disclosure before spinning alongside automatic deposit verification, without changing the wheel's appearance or existing balances. Describe the fixed schedule and maximum of 700 new coins openly; do not present fixed awards as random or imply the wheel can reach the requested 1,000-coin cash-exchange minimum by itself. Cash exchange remains unavailable unless separately implemented with an agreed payout process.

**Why:** the user approved proceeding with the disclosure after the fixed schedule and unreachable exchange threshold were explained.

**How to apply:** retain the existing cooldown and deposit eligibility. Track access periods persistently, not by capped history length or device storage. Do not reset existing balances or history when changing the reward scheme; existing used spin slots remain used. Missed slots do not carry into a later deposit-unlocked period.

The user also requested a separate currency called «Монеты», a displayed balance, and exchange into real money at 1,000 coins = 5,000 rubles, with no exchange below 1,000 coins. Do not treat this request as permission to trust browser-stored game points as cash-redeemable balances.

**Why:** these are the user's explicit business requirements, separate from the existing USD-based signal access rules.

**How to apply:** implement fixed three-day access after a qualifying deposit-history check, with one spin per day. Use verified dated deposit records and a defined ruble conversion method, never the current trading balance or lifetime deposit totals. Confirm the source of redeemable coins and payout handling before enabling real-money redemption.

The existing partner user-info endpoint returned HTTP 200 during inspection but exposed lifetime deposit aggregates and the first-deposit date, not a list of dated deposits. This does not establish that the provider has no separate history endpoint.

**Why:** lifetime totals cannot prove the amount deposited in the last three days.

**How to apply:** do not invent history from aggregate totals. The user said no documentation is available and asked to proceed without it. The chosen constrained implementation records increases between server observations, using the earlier observation as the conservative lower time bound. Historical totals establish a baseline only; a recent first-deposit date may establish a conservative initial window. Sparse observations can therefore shorten or deny eligibility rather than grant access on unproven dates. Explain this limitation; do not describe the observation log as an exact provider transaction history.

For USD-denominated provider aggregates, use the official CBR USD/RUB rate at confirmation, not the fixed customer-facing tariff amounts as an exchange rate. Interpret one spin per day as at least 24 hours between spins across devices, with at most three spins per access grant. Rechecking or a larger top-up must not reset that cooldown; consumed deposit evidence cannot renew access without new qualifying top-ups.

**Why:** provider dates are incomplete, arbitrary ruble conversions would misclassify deposit thresholds, and a new device or repeated check must not create additional awards.

**How to apply:** keep eligibility and awards server-authoritative; leave old browser-only game points separate rather than importing an untrusted balance. Do not extend access past the conservative three-day window merely because the user checks again.

Maintenance requested while adjusting this wheel is temporary, not a daily restriction. Preserve administrator access and interpret the agreed end time in Kyiv time.

**Why:** the user explicitly corrected the interpretation of 21:00–01:00 as an everyday schedule.

**How to apply:** use a single absolute end instant for the agreed maintenance window; do not silently repeat it on following days.
