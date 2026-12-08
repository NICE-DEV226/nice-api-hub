import type { MediaResult } from "@/lib/media-types";
import { BrandIcon } from "@/components/site/brand-icon";
import { detectPlatform } from "@/lib/platform-detect";

function fmtDuration(seconds: number | null): string | null {
  if (!seconds || seconds <= 0) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.round(seconds % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

export function MediaSummaryCard({ media }: { media: MediaResult }) {
  const duration = fmtDuration(media.durationSeconds);
  const platformName = detectPlatform(media.sourceUrl)?.name ?? media.platform;

  return (
    <div className="flex gap-4">
      <div className="aspect-video w-32 shrink-0 self-start overflow-hidden rounded-lg bg-panel-2 sm:w-44">
        {media.thumbnail ? (
          // Thumbnails come from arbitrary CDNs; next/image remotePatterns would need a wildcard.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={media.thumbnail}
            alt=""
            className="size-full object-cover"
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-fog">
            <BrandIcon platform={media.platform} className="size-8" />
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="line-clamp-3 text-pretty text-base font-semibold leading-snug text-snow">
          {media.title ?? "Untitled media"}
        </h2>
        {media.author ? <p className="truncate text-sm text-mist">{media.author}</p> : null}
        <p className="mt-auto flex items-center gap-2 text-sm text-fog">
          <BrandIcon platform={media.platform} className="size-4 shrink-0" />
          <span className="truncate">{platformName}</span>
          {duration ? <span className="tabular-nums">· {duration}</span> : null}
        </p>
      </div>
    </div>
  );
}
