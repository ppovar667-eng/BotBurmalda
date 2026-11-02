import assert from "node:assert/strict";
import test from "node:test";
import { buildPocketPartnerUserInfoUrl } from "./pocket-partner-auth.ts";

test("builds the documented Pocket Partners URL with an MD5 signature", () => {
  assert.equal(
    buildPocketPartnerUserInfoUrl(
      "100000001",
      "857649",
      "test-token-for-unit-test",
    ),
    "https://pocketpartners.com/api/user-info/100000001/857649/d46a1d79b5c0530074e690bde1848712",
  );
});

test("does not put the API token itself in the request URL", () => {
  const token = "test-token-for-unit-test";
  const url = buildPocketPartnerUserInfoUrl("100000001", "857649", token);

  assert.equal(url.includes(token), false);
  assert.equal(url.includes("Bearer"), false);
});
