# X banner hand-over

Render the 50:11 banner to a temporary file under `.grok/`, not into `public/`.
After the file is complete, move it into the public directory atomically:

```sh
node scripts/write-atomic.mjs .grok/x-banner.jpg.tmp public/x-banner.jpg
```
