# Open Graph brand assets

Use this pass to create the share card and supporting brand assets for the app.

## Brand-asset pass:

Start the brand-asset work, then continue with the final verification without waiting for a task result. Never `wait_tasks`; never `get_task_output`. While the pass is running it may write `/workspace/.grok/og-pending`; this marker expires after 10 minutes, so it cannot hide a missing card indefinitely.

For a game, create a custom share card, set `type` to `x:game` in `src/lib/og/site.json`, and create `public/x-banner.jpg`. For a plain utility, a custom share card is still preferred; keep the existing platform card only when the brand brief calls for it.

Stage generated files under `/workspace/.grok/`, outside `public/`, then hand them over atomically:

```sh
node scripts/write-atomic.mjs .grok/og.jpg.tmp public/og.jpg
```

Before handing off, run the repository check:

```sh
node scripts/brand-check.mjs
```

The check reads files from disk and requires the completed pass to include a custom share card.
