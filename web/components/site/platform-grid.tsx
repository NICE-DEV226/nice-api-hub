import { BrandIcon } from "./brand-icon";

const PLATFORMS = [
  { id: "youtube", name: "YouTube", note: "Video and audio, up to 4K" },
  { id: "tiktok", name: "TikTok", note: "Video without the watermark" },
  { id: "twitter", name: "X / Twitter", note: "Video and GIFs" },
  { id: "instagram", name: "Instagram", note: "Reels and posts" },
  { id: "facebook", name: "Facebook", note: "Public videos" },
  { id: "soundcloud", name: "SoundCloud", note: "Audio tracks" },
  { id: "linkedin", name: "LinkedIn", note: "Public posts" },
  { id: "pinterest", name: "Pinterest", note: "Video pins" },
  { id: "dailymotion", name: "Dailymotion", note: "Video" },
  { id: "bluesky", name: "Bluesky", note: "Video and images" },
];

export function PlatformGrid() {
  return (
    <section id="platforms" className="mx-auto w-full max-w-3xl scroll-mt-16 border-t border-edge-soft px-4 py-12 sm:py-16">
      <h2 className="text-balance text-2xl font-bold tracking-tight text-snow sm:text-3xl">
        If it&apos;s public, it&apos;s probably here
      </h2>
      <ul className="mt-6 grid gap-x-10 sm:grid-cols-2">
        {PLATFORMS.map((p) => (
          <li key={p.id} className="flex items-center gap-4 border-b border-edge-soft py-3.5">
            <BrandIcon platform={p.id} className="size-6 shrink-0 text-mist" />
            <div>
              <p className="font-semibold leading-snug text-snow">{p.name}</p>
              <p className="text-sm leading-snug text-fog">{p.note}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-sm text-fog">
        Private and members-only content can&apos;t be downloaded, and availability depends on each platform.
      </p>
    </section>
  );
}
