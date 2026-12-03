---
name: Partner API availability
description: Shared partner quota can make valid account IDs temporarily fail verification.
---

Treat partner HTTP 429 as a provider availability problem, not proof that an ID is invalid or lacks a deposit. Foreground sign-in and background deposit polling share the same provider quota. Preserve identity, deposit, and one-to-one binding checks when handling outages.

**Why:** Production verification failures coincided with provider throttling and a shared cooldown, while a subsequent live check of the affected account confirmed valid registration and deposit data. Changing credentials or bypassing eligibility would not address that failure.

**How to apply:** Prioritize sign-in over queued polls, coalesce duplicate reads, keep any success cache short-lived, and respect provider retry timing. A process-local queue does not coordinate quota across autoscaled instances or another bot using the same credential; do not claim it eliminates upstream throttling.
