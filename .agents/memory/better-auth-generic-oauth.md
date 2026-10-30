---
name: Better Auth generic OAuth
description: Compatibility note for generic OAuth provider calls in newer Better Auth versions.
---

In Better Auth 1.7.x, `genericOAuth` registers providers as ordinary social providers. Use `authClient.signIn.social({ provider })` on the client and `auth.api.signInSocial` on the server; the old `genericOAuthClient` and `signInWithOAuth2` APIs are not present.

**Why:** the repository's original auth flow targeted the older plugin-specific interface, while the package update required by the environment moved generic OAuth onto the standard social-provider path.

**How to apply:** when upgrading Better Auth, inspect the installed declarations and preserve `disableRedirect: true` where a custom popup handler expects a JSON response and performs the redirect itself.
