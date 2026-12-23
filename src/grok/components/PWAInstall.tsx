// @ts-nocheck
import { useEffect, useState } from "react";
import { Download, Share, X, WifiOff } from "lucide-react";
import { cn } from "../utils/cn";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    setIsInstalled(isStandalone);
    setIsIOS(/iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase()));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, install };
}

export function PWAInstallButton({ className }: { className?: string }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className={cn(
          "press flex h-9 items-center gap-1.5 rounded-full bg-[#007aff] px-4 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(0,122,255,.32)]",
          className,
        )}
      >
        <Download size={14} /> Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className={cn(
            "press lg-pill flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold",
            className,
          )}
        >
          <Share size={14} className="text-[#007aff]" /> Install on iOS
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
            <div className="lg-card w-full max-w-sm rounded-[26px] p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-[17px] font-bold">Install VisaHOBe</h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="press flex h-7 w-7 items-center justify-center rounded-full bg-fill text-label2"
                >
                  <X size={14} />
                </button>
              </div>
              <p className="mt-2.5 text-[14px] leading-relaxed text-label2">
                1. Tap the <strong>Share</strong> button in Safari.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.<br />
                3. Tap <strong>Add</strong> for full-screen native app mode.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="press mt-4 w-full rounded-[14px] bg-[#007aff] py-2.5 text-[14.5px] font-semibold text-white"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const [online, setOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  if (online) return null;

  return (
    <div className="toast-in fixed bottom-[calc(env(safe-area-inset-bottom)+14px)] left-1/2 z-[85] flex items-center gap-2 rounded-full bg-[#ff9500] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-lg">
      <WifiOff size={13} /> Offline — cached mode
    </div>
  );
}
