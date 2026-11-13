---
name: Signal statistics integrity
description: Rules for trustworthy outcome totals and performance claims in PRIME BOT.
---

PRIME BOT actual performance totals and hit rates must come from verified individual attempt outcomes. Count each losing attempt as a loss, including attempts that lead to an overlay; keep recovery control separate from statistical accounting. Only equal entry and closing prices are a draw, and draws stay out of the hit-rate denominator. Identify verified data as local to this browser rather than platform-wide. Never present synthetic performance as historical results; any optional demo must be prominently labeled, separate, static, and excluded from real statistics.

**Why:** The user requested that every failed attempt count as a loss, not just the final outcome of a recovery series. Synthetic performance presented as historical results would mislead users.

**How to apply:** When changing the journal, statistics, or performance copy, preserve the verified-outcome rules and clearly state data scope. Keep any demo UI static and distinct, and treat historical results as non-predictive.
