"use client";

import { useState } from "react";
import { motion } from "framer-motion";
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
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 }}
    >
      <button
        type="button"
        onClick={start}
        disabled={phase !== "idle"}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-edge bg-panel-2 text-sm font-medium text-mist transition-colors hover:border-accent/50 hover:text-snow disabled:cursor-wait disabled:opacity-60"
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
        <p className="mt-2 text-center text-xs text-fog">
          512×512 GIF — in WhatsApp: sticker icon → + → Create sticker → pick this file.
        </p>
      ) : null}
      {fileUrl ? <FileLinkHint href={fileUrl} /> : null}
    </motion.div>
  );
}
