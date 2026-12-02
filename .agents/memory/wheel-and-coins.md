---
name: Wheel and coin rules
description: User-requested wheel access and coin exchange business rules, separate from signal access.
---

The user requested one wheel spin per day, with access to spin for three consecutive days for users whose deposits in the last three days total at least 5,000 rubles. The user chose a fixed three-day access grant, not a rolling eligibility check each day. Base awards remain fixed: first access period 500/0/100 coins, second period after qualifying new deposits 100/0/0, all subsequent periods zero. In the latest clarification the user restored deposit-based multipliers: at least 5,000 rubles → ×1, 20,000 → ×4, 50,000 → ×10. This supersedes the earlier no-multiplier instruction.

The user wants wheel access to open automatically after the qualifying deposit is confirmed, without pressing a verification or activation button. Do not automatically spend a spin or award coins during the background check.

Administrators must have permanent maximum wheel rank ×10 without deposits or partner-API confirmation. The ordinary daily spin cooldown and existing balances/history still apply; admin access periods renew without requiring top-ups.

**Why:** the user explicitly requested permanent maximum rank because admin access was still unable to spin.

**How to apply:** resolve the configured admin Pocket ID from the authenticated server identity, bypass deposit/FX verification for that role, and preserve previously used slots and the shared base prize schedule rather than resetting rewards on every visit.

**Why:** the user clarified that the requested automatic access concerns the wheel, not a change to the bot's signal-access rules.

The user subsequently required the 1,000-coin threshold to be unreachable at every multiplier, including ×10. A shared lifetime cap of 700 coins now applies to future awards at all ranks, including admins. Keep earlier larger balances intact; do not pretend those historical balances were always below the threshold. Spending or later balance reductions must not reset lifetime earning allowance.

**Why:** the user explicitly requested that no multiplier allow reaching the threshold; old earned balances must not be silently deleted.

The user accepted a compact readable disclosure before spinning alongside automatic deposit verification. Disclose the fixed base schedule, the shared 700-coin cap and the unreachable 1,000-coin threshold clearly. Show actual capped prizes on the wheel, never an uncapped ×10 amount that cannot be credited. Cash exchange remains unavailable unless separately implemented with an agreed payout process.

**Why:** the user approved proceeding with a readable disclosure; restoring multipliers does not authorize concealing the fixed schedule or claiming available cash payouts.

**How to apply:** retain the existing cooldown and deposit eligibility. Track access periods persistently, not by capped history length or device storage. Higher tiers affect future awards only, without resetting expiry, balances, history or used spin slots. Missed slots do not carry into a later deposit-unlocked period.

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
