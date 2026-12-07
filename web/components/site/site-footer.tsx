import Link from "next/link";

import { BrandIcon } from "./brand-icon";

export function SiteFooter() {
  return (
    <footer className="border-t border-edge-soft">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-8 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/" className="font-mono text-lg font-bold text-accent">
          nah
        </Link>
        <p className="max-w-md text-sm text-fog">
          Only download content you have the right to save.
        </p>
        <a
          href="https://github.com/NICE-DEV226/nice-api-hub"
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-11 items-center gap-2 text-sm text-mist transition-colors hover:text-snow"
        >
          <BrandIcon platform="github" className="size-4" />
          Open source on GitHub
        </a>
      </div>
    </footer>
  );
}
