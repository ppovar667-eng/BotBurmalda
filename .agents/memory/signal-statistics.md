---
name: Signal statistics integrity
description: Rules for trustworthy outcome totals and performance claims in PRIME BOT.
---

PRIME BOT performance statistics count completed signal series, not individual recovery attempts. A loss counts only after the original signal and all three overlays lose. Intermediate losses remain recovery markers and do not increase losses or the hit-rate denominator. A win during recovery counts as one series win. Only equal entry and closing prices are a draw, and draws stay out of the hit-rate denominator. Identify verified data as local to this browser rather than platform-wide. Never present synthetic performance as historical results.

**Why:** The user clarified: «Минус должен считаться после 3 перекрытий». This supersedes the earlier per-attempt interpretation.

**How to apply:** When changing the journal, statistics, or performance copy, preserve the verified-outcome rules and clearly state data scope. Keep any demo UI static and distinct, and treat historical results as non-predictive.
