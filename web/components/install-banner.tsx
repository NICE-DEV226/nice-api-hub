"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "nah-install-dismissed";
const subscribeNothing = () => () => {};

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari exposes this non-standard flag
    (navigator as { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) &&
    /safari/i.test(navigator.userAgent) &&
    !/crios|fxios|edgios/i.test(navigator.userAgent)
  );
}

/**
 * One-tap install banner. Chrome/Android fires `beforeinstallprompt` (we keep
 * the event and trigger it ourselves); iOS has no such API, so we show manual
 * Share → Add to Home Screen instructions instead. Dismissal is remembered.
 */
export function InstallBanner() {
  // false on the server, true on the client — avoids hydration mismatch and
  // setState-in-effect for the browser-only checks below.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!mounted || installed || dismissed || isStandalone() || localStorage.getItem(DISMISS_KEY)) {
    return null;
  }
  const iosHint = isIosSafari();
  if (!deferred && !iosHint) return null;

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === "accepted") setInstalled(true);
    setDeferred(null);
  };

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  return (
    <div className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-lg border border-edge bg-panel p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)] sm:inset-x-auto sm:right-6 sm:bottom-6">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-2 top-2 rounded-md p-1.5 text-fog transition-colors hover:bg-panel-2 hover:text-snow"
      >
        <X className="size-4" />
      </button>
      <p className="pr-6 text-sm font-semibold text-snow">Install nah</p>
      <p className="mt-0.5 text-xs leading-relaxed text-fog">
        {iosHint
          ? "Tap Share, then “Add to Home Screen” for a fullscreen app."
          : "Get the full-screen app — no browser bar, one tap to download."}
      </p>
      <div className="mt-3 flex items-center gap-2">
        {deferred ? (
          <button
            type="button"
            onClick={install}
            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md bg-accent text-sm font-semibold text-ink transition-colors hover:bg-[#79b8ff]"
          >
            <Download className="size-4" />
            Install
          </button>
        ) : iosHint ? (
          <span className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-edge bg-panel-2 text-sm text-mist">
            <Share className="size-4" />
            Share → Add to Home Screen
          </span>
        ) : null}
        <button
          type="button"
          onClick={dismiss}
          className="h-9 rounded-md px-3 text-sm text-fog transition-colors hover:text-snow"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
