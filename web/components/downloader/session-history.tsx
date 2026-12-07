"use client";

import { useSyncExternalStore } from "react";

import { BrandIcon } from "@/components/site/brand-icon";
import { EMPTY_RECENTS, getRecentSnapshot, subscribeRecents } from "@/lib/session-recents";

interface SessionHistoryProps {
  onPick: (url: string) => void;
}

function timeAgo(at: number): string {
  const s = Math.floor((Date.now() - at) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

/** Recent downloads, kept in this browser's localStorage only. */
export function SessionHistory({ onPick }: SessionHistoryProps) {
  const items = useSyncExternalStore(subscribeRecents, getRecentSnapshot, () => EMPTY_RECENTS);

  if (items.length === 0) return null;

  return (
    <section className="w-full border-t border-edge pt-4" aria-label="Recent downloads">
      <h3 className="text-sm font-semibold text-snow">Recent on this device</h3>
      <ul className="mt-1">
        {items.map((item) => (
          <li key={item.url}>
            <button
              type="button"
              onClick={() => onPick(item.url)}
              className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 text-left transition-colors hover:bg-panel-2"
            >
              <BrandIcon platform={item.platform} className="size-4 shrink-0 text-fog" />
              <span className="min-w-0 flex-1 truncate text-mist">{item.title}</span>
              <span className="shrink-0 text-sm text-fog">{timeAgo(item.at)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
