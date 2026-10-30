# Open Graph site configuration hand-over

Write the completed configuration to a temporary file under `.grok/`. Validate
the JSON, then atomically replace the app's configuration:

```sh
node scripts/write-atomic.mjs .grok/site.json.tmp src/lib/og/site.json
```
