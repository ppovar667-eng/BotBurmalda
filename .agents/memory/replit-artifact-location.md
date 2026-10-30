---
name: Replit artifact location
description: Placement of this repository's web app for Replit preview routing.
---

Keep the active web app in the workspace's top-level `artifacts/<slug>` directory. A running service nested inside a cloned repository was not exposed by the Replit preview router; placing the artifact at the workspace level resolved routing.

**Why:** The preview router did not serve the nested app at `/` even though Vite was listening. The top-level artifact path matched Replit's managed preview routing.

**How to apply:** When importing or relocating this app in Replit, keep `artifacts/yuratrade` at the workspace root and preserve its managed artifact metadata there.
