"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Sticker } from "lucide-react";

import { startDownload } from "@/lib/start-download";

import { FileLinkHint } from "./file-link-hint";

interface StickerButtonProps {
  mediaUrl: string;
  onError: (title: string, detail?: string, code?: string) => void;
}

type Phase = "idle" | "minting" | "started";

/** Secondary action: re-encode the video as a 512×512 GIF for WhatsApp's sticker maker. */
export function StickerButton({ mediaUrl, onError }: StickerButtonProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [fileUrl, setFileUrl] = useState<string | null>(null);

  const start = async () => {
    if (phase !== "idle") return;
    setPhase("minting");
    try {
      const res = await fetch("/api/media/download-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: mediaUrl, sticker: true }),
      });
      const body = (await res.json()) as { url?: string; code?: string; detail?: string };
      if (!res.ok || !body.url) {
        onError("Couldn't make the sticker", body.detail, body.code);
        setPhase("idle");
        return;
      }
      startDownload(body.url);
      setFileUrl(body.url);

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
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-edge bg-panel-2 font-medium text-snow transition-colors hover:border-fog disabled:cursor-wait"
      >
        {phase === "minting" ? (
          <Loader2 className="size-4 animate-spin" />
        ) : phase === "started" ? (
          <CheckCircle2 className="size-4 text-mint" />
        ) : (
          <Sticker className="size-4" />
        )}
        {phase === "minting"
          ? "Rendering sticker…"
          : phase === "started"
            ? "Sticker downloaded"
            : "WhatsApp sticker (.gif)"}
      </button>
      {phase === "started" ? (
        <p className="mt-3 text-center text-sm text-mist">
          512×512 GIF. In WhatsApp: sticker icon, then +, then Create sticker, then pick this file.
        </p>
      ) : null}
      {fileUrl ? <FileLinkHint href={fileUrl} /> : null}
    </div>
  );
}
