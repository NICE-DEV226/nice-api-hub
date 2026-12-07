"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";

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
 * Install prompt, rendered as a slim bar above the page rather than floating over it, so it
 * never covers content. Chrome/Android fires `beforeinstallprompt` (we keep the event and
 * trigger it ourselves); iOS has no such API, so we show Share → Add to Home Screen steps.
 * Dismissal is remembered.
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
    <div role="region" aria-label="Install nah" className="border-b border-edge bg-panel">
      <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-2">
        <p className="min-w-0 flex-1 text-sm text-mist">
          {iosHint
            ? "Add nah to your home screen: tap Share, then Add to Home Screen."
            : "Install nah to open it in one tap, like an app."}
        </p>
        {deferred ? (
          <button
            type="button"
            onClick={install}
            className="h-10 shrink-0 rounded-lg bg-accent px-4 text-sm font-semibold text-ink transition-colors hover:bg-accent-hover"
          >
            Install
          </button>
        ) : null}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss"
          className="flex size-10 shrink-0 items-center justify-center rounded-lg text-fog transition-colors hover:bg-panel-2 hover:text-snow"
        >
          <X className="size-5" />
        </button>
      </div>
    </div>
  );
}
