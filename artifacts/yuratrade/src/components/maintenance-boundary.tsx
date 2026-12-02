import { useEffect, useRef, useState, type ReactNode } from "react";
import { Wrench } from "lucide-react";
import { usePocket } from "@/lib/pocket";
import { useLanguage } from "@/lib/language";
import { useBotAvailability } from "@/lib/use-bot-availability";
import { BrandName } from "./brand";
import { Gate } from "./gate";

export function MaintenanceBoundary({ children }: { children: ReactNode }) {
  const { id, refreshAccount } = usePocket();
  const { language, t } = useLanguage();
  const status = useBotAvailability(id);
  const [adminLogin, setAdminLogin] = useState(false);
  const wasBlocked = useRef(false);
  useEffect(() => {
    if (status.checking) return;
    if (wasBlocked.current && !status.blocked) void refreshAccount();
    wasBlocked.current = status.blocked;
  }, [status.blocked, status.checking, refreshAccount]);
  if (status.checking) {
    return (
      <div className="stage grid min-h-dvh place-items-center px-4 text-center">
        <div role="status" className="space-y-3 text-sm text-muted">
          <p>{status.failed ? t("maintenance.checkFailed") : t("gate.loadingAccess")}</p>
          {status.failed ? <button className="btn-ghost" onClick={status.retry}>{t("maintenance.retry")}</button> : null}
        </div>
      </div>
    );
  }
  if (!status.blocked) return <>{children}</>;
  if (adminLogin) {
    return <><button className="btn-ghost m-4" onClick={() => setAdminLogin(false)}>{t("maintenance.back")}</button><Gate /></>;
  }
  return (
    <main className="stage grid min-h-dvh place-items-center px-4 py-10" data-testid="screen-maintenance" lang={language}>
      <section className="panel w-full max-w-md space-y-5 p-6 text-center" role="status" aria-live="polite">
        <p className="text-xl font-bold"><BrandName /></p>
        <Wrench className="mx-auto size-10 text-blue-soft" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-fg">{t("maintenance.title")}</h1>
        <p className="text-sm leading-relaxed text-muted">{t("maintenance.body")}</p>
        <p className="text-sm text-blue-soft">{t("maintenance.once")}</p>
        <button className="btn-prime w-full" onClick={() => { status.retry(); void refreshAccount(); }}>{t("maintenance.retry")}</button>
        <button className="btn-ghost w-full" data-testid="button-maintenance-admin" onClick={() => setAdminLogin(true)}>{t("maintenance.admin")}</button>
      </section>
    </main>
  );
}
