import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { Gate } from "@/components/gate";
import { Shell } from "@/components/shell";
import { PocketProvider, usePocket } from "@/lib/pocket";
import { LanguageProvider, useLanguage } from "@/lib/language";
import { MaintenanceBoundary } from "@/components/maintenance-boundary";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "PRIME BOT" },
      { name: "theme-color", content: "#080b12" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@500;600;700;800&family=JetBrains+Mono:wght@500;600;700&display=swap",
      },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
  }),
  component: () => (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script src="https://telegram.org/js/telegram-web-app.js"></script>
      </head>
      <body>
        <PreviewHostBridge />
        <AuthProvider>
          <PocketProvider>
            <LanguageProvider>
              <Frame />
            </LanguageProvider>
          </PocketProvider>
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});

function Frame() {
  return <MaintenanceBoundary><AccessFrame /></MaintenanceBoundary>;
}

function AccessFrame() {
  const { ready, id } = usePocket();
  const { t } = useLanguage();
  if (!ready) {
    return (
      <div className="stage grid min-h-dvh place-items-center px-4">
        <p role="status" className="text-sm font-medium text-muted">
          {t("gate.loadingAccess")}
        </p>
      </div>
    );
  }
  if (!id) return <Gate />;
  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}
