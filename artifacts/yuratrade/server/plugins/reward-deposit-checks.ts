import { startRewardDepositChecks } from "../../src/lib/reward-checks-worker.server";

export default function rewardDepositChecksPlugin(app: { hooks: { hook: (name: "close", callback: () => void) => void } }) {
  app.hooks.hook("close", startRewardDepositChecks());
}
