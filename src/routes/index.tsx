import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";

const App = lazy(() => import("@/grok/App"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VisaHOBe Agent" },
      { name: "description", content: "Real-time visa intelligence, document assessment, live browser, and specialized AI agents." },
      { property: "og:title", content: "VisaHOBe Agent" },
      { property: "og:description", content: "Real-time visa intelligence, document assessment, and live browser agents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Pwa() {
  useEffect(() => {
    if ("serviceWorker" in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register("/sw.js").then((reg) => {
        const refresh = () => { if (reg.waiting) reg.waiting.postMessage("SKIP_WAITING"); };
        refresh();
        reg.addEventListener("updatefound", refresh);
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      }).catch(() => {});
      let reloaded = false;
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || reloaded) return;
        reloaded = true;
        location.reload();
      });
    }
    const h = (e: Event) => { e.preventDefault(); (window as any).__installPrompt = e; };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  return null;
}

function Index() {
  return (
    <div className="h-dvh">
      <ClientOnly fallback={null}>
        <Pwa />
        <Suspense fallback={null}>
          <App />
        </Suspense>
      </ClientOnly>
    </div>
  );
}
