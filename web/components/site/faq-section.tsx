import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "Is nah really free?",
    a: "Yes. No account, no paywall, no ads. The project is open source and you can run the whole stack yourself with Docker.",
  },
  {
    q: "Why can't I download a private or members-only video?",
    a: "nah only fetches content anyone can open without logging in. Private videos, posts behind a login and subscriber-only media are out of reach, as with every downloader.",
  },
  {
    q: "Do you keep my downloads or links?",
    a: "Downloaded files are never stored: they pass through to your device. A link you paste is used to look up the media, and the server's operational logs can briefly include request addresses. The “Recent” list on this page lives only in your browser.",
  },
  {
    q: "Which formats can I get?",
    a: "Whatever the source offers: video up to 4K where available, MP3 audio, or the original audio. When a site keeps sound and picture separate, nah merges them for you.",
  },
  {
    q: "Is it legal to download videos?",
    a: "nah is a tool, not legal advice. Only save content you own or have permission to keep, and respect each platform's terms and copyright rules.",
  },
];

export function FaqSection() {
  return (
    <section id="faq" className="mx-auto w-full max-w-3xl scroll-mt-16 border-t border-edge-soft px-4 py-12 sm:py-16">
      <h2 className="text-balance text-2xl font-bold tracking-tight text-snow sm:text-3xl">Questions</h2>
      <div className="mt-6">
        {FAQS.map((f) => (
          <details key={f.q} className="group border-b border-edge-soft">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold text-snow marker:hidden [&::-webkit-details-marker]:hidden">
              {f.q}
              <ChevronDown className="size-5 shrink-0 text-fog transition-transform group-open:rotate-180 group-open:text-accent" />
            </summary>
            <p className="max-w-prose pb-5 text-pretty text-mist">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
