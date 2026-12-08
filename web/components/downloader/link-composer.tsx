"use client";

import { useState } from "react";
import { Check, ClipboardPaste, Loader2, TriangleAlert } from "lucide-react";

import { detectPlatform } from "@/lib/platform-detect";
import { BrandIcon } from "@/components/site/brand-icon";

interface LinkComposerProps {
  onSubmit: (url: string) => void;
  busy: boolean;
  initialUrl?: string;
}

export function LinkComposer({ onSubmit, busy, initialUrl }: LinkComposerProps) {
  const [url, setUrl] = useState(initialUrl ?? "");
  const [pasted, setPasted] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (trimmed && !busy) onSubmit(trimmed);
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        setPasted(true);
        setTimeout(() => setPasted(false), 1500);
      }
    } catch {
      /* clipboard permission denied — user can paste manually */
    }
  };

  const trimmed = url.trim();
  const detected = trimmed.length > 3 ? detectPlatform(trimmed) : null;
  const unknownHost =
    trimmed.length > 3 && !detected && /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);

  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <input
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste a video or audio link"
            aria-label="Link to a video or audio"
            className="h-14 w-full rounded-xl border border-edge bg-ink pl-4 pr-14 text-base text-snow placeholder:text-fog focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
          <button
            type="button"
            onClick={paste}
            aria-label={pasted ? "Pasted" : "Paste from clipboard"}
            title="Paste from clipboard"
            className="absolute right-1.5 top-1.5 flex size-11 items-center justify-center rounded-lg text-fog transition-colors hover:bg-panel-2 hover:text-snow"
          >
            {pasted ? <Check className="size-5 text-mint" /> : <ClipboardPaste className="size-5" />}
          </button>
        </div>
        <button
          type="submit"
          aria-busy={busy}
          className="flex h-14 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-7 text-base font-semibold text-ink transition-colors hover:bg-accent-hover active:bg-accent-hover aria-busy:cursor-wait"
        >
          {busy ? <Loader2 className="size-5 animate-spin" /> : null}
          {busy ? "Checking…" : "Check link"}
        </button>
      </div>

      {detected ? (
        <p className="flex items-center gap-2 text-sm text-mist">
          <BrandIcon platform={detected.id} className="size-4 text-mist" />
          {detected.name} link
          <Check className="size-4 text-mint" aria-hidden />
        </p>
      ) : unknownHost ? (
        <p className="flex items-start gap-2 text-sm text-amber">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          We don&apos;t recognise this site. Check the list of supported platforms below.
        </p>
      ) : null}
    </form>
  );
}
