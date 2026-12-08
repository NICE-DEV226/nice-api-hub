"use client";

import { motion } from "framer-motion";

/** Placeholder shaped like the result, shown while the gateway looks the link up. */
export function ResolvingState() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="w-full border-t border-edge pt-5"
      role="status"
      aria-live="polite"
    >
      <div className="flex gap-4">
        <div className="aspect-video w-32 shrink-0 animate-pulse rounded-lg bg-panel-2 sm:w-44" />
        <div className="flex min-w-0 flex-1 flex-col gap-3 py-1">
          <div className="h-4 w-4/5 animate-pulse rounded bg-panel-2" />
          <div className="h-4 w-3/5 animate-pulse rounded bg-panel-2" />
          <div className="h-3 w-2/5 animate-pulse rounded bg-panel-2" />
        </div>
      </div>
      <p className="mt-4 text-sm text-fog">Looking up your link. This usually takes a few seconds.</p>
    </motion.div>
  );
}
