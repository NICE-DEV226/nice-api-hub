import { DownloaderShell } from "@/components/downloader/downloader-shell";
import { BrandIcon } from "./brand-icon";

const LOGOS = [
  ["youtube", "YouTube"],
  ["tiktok", "TikTok"],
  ["instagram", "Instagram"],
  ["twitter", "X"],
  ["facebook", "Facebook"],
  ["soundcloud", "SoundCloud"],
  ["pinterest", "Pinterest"],
  ["dailymotion", "Dailymotion"],
  ["bluesky", "Bluesky"],
] as const;

export function Hero() {
  return (
    <section className="mx-auto w-full max-w-2xl px-4 pb-14 pt-10 sm:pb-20 sm:pt-20">
      <div className="nah-rise text-center">
        <h1 className="text-balance text-4xl font-bold leading-[1.08] tracking-tight text-snow sm:text-6xl">
          Paste a link.
          <br />
          <span className="text-accent">Get the file.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-pretty text-base text-mist sm:text-lg">
          Save videos and audio from the sites you already use. Free, no account, nothing to install.
        </p>
      </div>

      <div className="nah-rise mt-8 rounded-2xl border border-edge bg-panel p-3 [animation-delay:120ms] sm:mt-10 sm:p-5">
        <DownloaderShell />
      </div>

      <ul className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-3 sm:gap-x-6 text-fog" aria-label="Supported platforms">
        {LOGOS.map(([id, name]) => (
          <li key={id} title={name}>
            <BrandIcon platform={id} className="size-5" />
            <span className="sr-only">{name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
