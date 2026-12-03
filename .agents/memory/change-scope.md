---
name: Requested change scope
description: User constraints on wheel tests and unrelated existing errors.
---

Do not run wheel tests. Leave the existing unrelated wheel-page type errors alone.

**Why:** The user explicitly said “Не нужно никаких тестов колеса” and “Те ошибки менять не нужно.”

**How to apply:** Keep unrelated requests scoped to their requested behavior. Do not run the full application test suite if it includes wheel tests; use targeted checks for the changed area.
