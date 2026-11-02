---
name: Pocket Option partner scope
description: The current partner/referral scope for PRIME BOT.
---

Pocket Option verification stays in Telegram chat: ask for the 9-digit Pocket Option ID, verify ordinary IDs through the partner API, and deny ordinary IDs absent from partner data. Any Telegram user who enters one of the configured Pocket Option admin IDs receives admin access without partner-record, deposit, or matching-Telegram-ID checks. Keep these admin claims separate from ordinary one-to-one bindings. After verification or an admin claim, show the optional menu with an “Open SignalAI” Mini App button, language selection, instructions, and support.

Use a permanent one-to-one binding for ordinary accounts: each Telegram user ID can link to only one Pocket Option ID, and each Pocket Option ID to only one Telegram user ID. Admin Pocket Option IDs may be claimed by multiple Telegram users in separate admin-access records. Do not offer an in-app disconnect or rebind path.

The partner response's positive `count_deposits` confirms a deposit. Signal eligibility and automatic tier selection use the same ordinary account's current partner-API `balance`, not `sum_ftd`, historical `sum_deposits`, or the shared market feed's balance.

The Telegram bot's admin bypass applies to all configured Pocket Option admin IDs: `113510708`, `92535291`, and `984367891`. Any Telegram user may enter one of these IDs; no exact Telegram-ID pairing is required.

**Why:** the user explicitly asked for any person entering a configured admin ID to receive admin access, without pairing it to a specific Telegram account. This intentionally makes the admin IDs shared access codes; anyone who knows one can claim its privileges. A live affected account had a first deposit below the signal threshold but a sufficient current balance after later top-ups; using the first deposit falsely blocked that account.

**How to apply:** enforce uniqueness on both IDs for ordinary bindings and fail closed on conflicts. Keep ordinary-user verification in chat and fail closed on partner API failures. Allow any Telegram user to claim one of the configured admin Pocket Option IDs without creating an ordinary one-to-one binding; persist that claim separately so Mini App access can resolve the selected admin ID. Show the optional launch menu after verification or an admin claim. Keep deposit confirmation separate from balance-based signal eligibility. Treat missing current balance as unavailable, not as a missing deposit; never substitute first-deposit or shared feed values.

Use the Pocket Partners v1 client API at `https://pocketpartners.me/api/v1/user-info/{user_id}/{partner_id}` with `Authorization: Bearer <token>` for this project's configured client API credential. Do not switch it to the separate `.com/api/user-info` MD5-signature scheme based on screenshots of that other API.

**Why:** A live request with the updated client credential returned HTTP 200 and parsed registration/deposit data through v1 Bearer auth, while the same credential received HTTP 403 through the MD5 endpoint. Correct credentials and API family must be tested together.

**How to apply:** Keep the token server-side and out of URLs and logs. Trim only outer whitespace; do not strip internal token characters or infer a key is invalid merely from internal whitespace. The successful live v1 request preserved those characters. Do not introduce speculative fallback authentication schemes.

Do not declare the partner integration fixed until a live request succeeds for a known ordinary referred account. A generic `403 access denied` does not establish whether the token, permissions, or access to the requested client caused the refusal.

**Why:** Correcting the documented request shape and replacing the token still produced the same generic refusal; unit tests and HTTP reachability could not establish account-verification success.

**How to apply:** Use a known-working ordinary client as a positive control when available. Keep authentication failures distinct from “not registered,” and request a sanitized working example or provider clarification rather than repeatedly rotating credentials or guessing request formats.
