import { createServerFn } from "@tanstack/react-start";
import { readMaintenanceInput } from "./maintenance-policy";

export const readBotAvailability = createServerFn({ method: "POST" })
  .validator(readMaintenanceInput)
  .handler(async ({ data }) => {
    const { readBotAvailabilityForTelegram } = await import("./pocket-gate.server");
    return readBotAvailabilityForTelegram(data.initData);
  });
