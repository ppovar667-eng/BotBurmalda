import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

// Check the actual dictionary without loading React or changing browser storage.
const source = readFileSync(new URL("./language.tsx", import.meta.url), "utf8");
const restoredCopy = JSON.parse(readFileSync(new URL("./language-core.json", import.meta.url), "utf8"));
const literal = source.match(/const copy = (\{[\s\S]*?\n\}) as const;/)?.[1];
assert.ok(literal, "Cannot find the translation dictionary");
const copy: Record<string, string[]> = JSON.parse(JSON.stringify(
  runInNewContext(`(${literal})`, { restoredCopy }, { timeout: 1000 }),
));

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : /\.tsx?$/.test(path) && !/\.test\./.test(path) ? [path] : [];
  });
}

test("every UI translation call has Russian, Ukrainian and English copy", () => {
  const used = new Set<string>();
  const root = fileURLToPath(new URL("../", import.meta.url));
  for (const file of sourceFiles(root)) {
    const content = readFileSync(file, "utf8");
    for (const match of content.matchAll(/(?<![\w.])t\(\s*["']([\w.]+)["']/g)) used.add(match[1]);
  }
  assert.ok(used.has("home.title") && used.has("history.title"), "UI translation scan must include real screens");
  for (const key of used) {
    assert.ok(Object.hasOwn(copy, key), `Missing translation: ${key}`);
    assert.equal(copy[key].length, 3, `Incomplete languages: ${key}`);
    for (const translation of copy[key]) assert.equal(typeof translation, "string", `Invalid copy: ${key}`);
  }
});

test("the complete dictionary contains readable text for each supported language", () => {
  for (const [key, translations] of Object.entries(copy)) {
    assert.equal(translations.length, 3, `Incomplete language tuple: ${key}`);
    for (const translation of translations) {
      assert.equal(typeof translation, "string", `Invalid translation: ${key}`);
      if (!["rewards.nextPrize", "rewards.schemeMax"].includes(key)) {
        assert.ok(translation.trim(), `Empty translation: ${key}`);
      }
      assert.ok(!translation.includes("\uFFFD"), `Broken encoding: ${key}`);
    }
  }
});

test("core screens resolve to human-readable text instead of translation keys", () => {
  for (const key of ["home.title", "signal.get", "history.title", "profile.title", "learn.title", "gate.brand"]) {
    assert.ok(copy[key], `Missing core screen copy: ${key}`);
    for (const value of copy[key]) assert.notEqual(value, key);
  }
});
