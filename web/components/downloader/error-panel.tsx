"use client";

import { motion } from "framer-motion";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorPanelProps {
  title: string;
  detail?: string;
  onRetry?: () => void;
}

/** Human-friendly mapping of gateway error codes to actionable messages. */
const HINTS: Record<string, string> = {
  content_unavailable: "The media is private, removed, or has no downloadable video.",
  blocked_url: "That link points somewhere the downloader isn't allowed to go.",
  rate_limited: "Too many requests — wait a moment and try again.",
  daily_quota: "The daily download quota has been reached.",
  no_such_media: "None of the available formats match that request.",
  upstream_unavailable: "The source platform didn't answer. Try again in a few seconds.",
  content_blocked:
    "This video is protected — platforms block downloads of major-label content. Try another link.",
  quota_exceeded: "Daily quota reached — try again after 00:00 UTC.",
  not_configured: "The downloader backend isn't configured yet.",
};

export function errorHint(code?: string): string | undefined {
  return code ? HINTS[code] : undefined;
}

export function ErrorPanel({ title, detail, onRetry }: ErrorPanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="w-full rounded-xl border border-rose/40 bg-rose/10 p-4"
      role="alert"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-rose" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-snow">{title}</p>
          {detail ? <p className="mt-1 text-mist">{detail}</p> : null}
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex h-11 items-center gap-2 rounded-lg border border-edge bg-panel-2 px-4 font-medium text-snow transition-colors hover:border-fog"
            >
              <RotateCcw className="size-4" aria-hidden />
              Try again
            </button>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
}
