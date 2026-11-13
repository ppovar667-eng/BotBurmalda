---
name: Signal access balance
description: The app's access threshold is lower than the displayed Basic tier threshold.
---

Keep signal access and Pocket Option balance checks in USD, with the existing thresholds and Basic-tier daily limit. Display the fixed tier prices as 5,000₽, 20,000₽, and 50,000₽; do not use these display amounts for eligibility calculations.

**Why:** the user changed the customer-facing tariff display to rubles while leaving partner balances and access rules unchanged.

**How to apply:** preserve this separation when changing plan display or access rules. Use the verified account's current partner-API balance for automatic eligibility and tiers, not its first deposit or the shared broker feed balance. A small first deposit must not permanently block access after later top-ups.
