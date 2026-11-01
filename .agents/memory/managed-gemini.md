---
name: Managed Gemini provider
description: User decision on which Gemini provider signal analysis should use.
---

Use the Replit-managed Gemini integration as the only provider for signal analysis. The existing `GEMINI_PRIMARY_API_KEY` secret should remain stored but must not be used by application code.

**Why:** the user explicitly asked to disable the primary key while keeping the saved secret.

**How to apply:** do not reintroduce direct-key priority or fallback for signal analysis unless the user asks to change this decision.
