import { createHash } from "node:crypto";

const POCKET_PARTNER_API_BASE_URL = "https://pocketpartners.com/api/user-info";

export function buildPocketPartnerUserInfoUrl(
  userId: string,
  partnerId: string,
  apiToken: string,
): string {
  const hash = createHash("md5")
    .update(`${userId}:${partnerId}:${apiToken}`, "utf8")
    .digest("hex");

  return [
    POCKET_PARTNER_API_BASE_URL,
    encodeURIComponent(userId),
    encodeURIComponent(partnerId),
    hash,
  ].join("/");
}
