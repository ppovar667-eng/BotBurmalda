import assert from "node:assert/strict";
import test from "node:test";
import { buildPocketPartnerUserInfoRequest } from "./pocket-partner-auth.ts";

test("builds the Pocket Partners v1 URL and Bearer authorization", () => {
  const request = buildPocketPartnerUserInfoRequest(
    "100000001",
    "857649",
    "test-token-for-unit-test",
  );
  assert.equal(
    request.url,
    "https://pocketpartners.me/api/v1/user-info/100000001/857649",
  );
  assert.deepEqual(request.headers, {
    Accept: "application/json",
    Authorization: "Bearer test-token-for-unit-test",
  });
});

test("does not put the API token itself in the request URL", () => {
  const token = "test-token-for-unit-test";
  const { url } = buildPocketPartnerUserInfoRequest("100000001", "857649", token);

  assert.equal(url.includes(token), false);
  assert.equal(url.includes("Bearer"), false);
});

test("trims outer whitespace without changing internal token characters", () => {
  const { headers } = buildPocketPartnerUserInfoRequest(
    "100000001", "857649", "  test token  ",
  );
  assert.equal(headers.Authorization, "Bearer test token");
});

test("rejects an empty API token", () => {
  assert.throws(
    () => buildPocketPartnerUserInfoRequest("100000001", "857649", " \n "),
    /configuration is missing/,
  );
});

test("encodes identifiers as individual path segments", () => {
  const { url } = buildPocketPartnerUserInfoRequest(
    "invalid/id", "invalid/partner", "test-token",
  );
  assert.equal(
    url,
    "https://pocketpartners.me/api/v1/user-info/invalid%2Fid/invalid%2Fpartner",
  );
});
