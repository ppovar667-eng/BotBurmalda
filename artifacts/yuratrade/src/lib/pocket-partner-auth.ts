const POCKET_PARTNER_API_BASE_URL = "https://pocketpartners.me/api/v1/user-info";

export function buildPocketPartnerUserInfoRequest(
  userId: string,
  partnerId: string,
  apiToken: string,
): { url: string; headers: Record<string, string> } {
  const token = apiToken.trim();
  if (!token) throw new Error("Partner API configuration is missing.");

  return {
    url: [
      POCKET_PARTNER_API_BASE_URL,
      encodeURIComponent(userId),
      encodeURIComponent(partnerId),
    ].join("/"),
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  };
}
