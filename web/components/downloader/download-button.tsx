"use client";

import { useState } from "react";
import { CheckCircle2, Download, Loader2 } from "lucide-react";

import type { DownloadLinkRequest } from "@/lib/nah-api";
import { pushRecent } from "@/lib/session-recents";
import { startDownload } from "@/lib/start-download";

import { FileLinkHint } from "./file-link-hint";

interface DownloadButtonProps {
  mediaUrl: string;
  mediaTitle: string;
  mediaPlatform: string;
  request: DownloadLinkRequest;
  choiceLabel: string;
  onError: (title: string, detail?: string, code?: string) => void;
}

type Phase = "idle" | "minting" | "started";

export function DownloadButton({
  mediaUrl,
  mediaTitle,
  mediaPlatform,
  request,
  choiceLabel,
  onError,
}: DownloadButtonProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [fileUrl, setFileUrl] = useState<string | null>(null);

  const start = async () => {
    if (phase !== "idle") return;
    setPhase("minting");
    try {
      const res = await fetch("/api/media/download-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      });
      const body = (await res.json()) as { url?: string; code?: string; detail?: string };
      if (!res.ok || !body.url) {
        onError("Couldn't prepare the download", body.detail, body.code);
        setPhase("idle");
        return;
      }
      // Hand the signed URL to the browser: the gateway streams the bytes
      // straight to the device — nothing large passes through this page.
      startDownload(body.url);
      setFileUrl(body.url);

      pushRecent({ url: mediaUrl, title: mediaTitle || "Untitled media", platform: mediaPlatform, at: Date.now() });
      setPhase("started");
      setTimeout(() => setPhase("idle"), 8000);
    } catch {
      onError("Couldn't reach the server", "Check your connection and try again.");
      setPhase("idle");
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={start}
        disabled={phase !== "idle"}
        className="flex h-14 w-full items-center justify-center gap-2.5 rounded-xl bg-accent px-4 text-base font-semibold text-ink transition-colors hover:bg-accent-hover disabled:cursor-wait"
      >
        {phase === "minting" ? (
          <Loader2 className="size-5 animate-spin" />
        ) : phase === "started" ? (
          <CheckCircle2 className="size-5" />
        ) : (
          <Download className="size-5" />
        )}
        <span className="min-w-0 truncate">
          {phase === "minting"
            ? "Preparing…"
            : phase === "started"
              ? "Download started"
              : `Download ${choiceLabel}`}
        </span>
      </button>
      {phase === "started" ? (
        <p className="mt-3 text-center text-sm text-mist">
          Your download has started. Check your downloads folder.
        </p>
      ) : null}
      {fileUrl ? <FileLinkHint href={fileUrl} /> : null}
    </div>
  );
}
