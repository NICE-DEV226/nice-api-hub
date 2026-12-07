"use client";

import { Check } from "lucide-react";
import { clsx } from "clsx";

import type { FormatChoice } from "@/lib/format-options";

interface FormatSelectorProps {
  choices: FormatChoice[];
  selected: number;
  onSelect: (index: number) => void;
}

export function FormatSelector({ choices, selected, onSelect }: FormatSelectorProps) {
  const videos = choices.filter((c) => c.kind === "video");
  const audios = choices.filter((c) => c.kind === "audio");

  const renderChoice = (choice: FormatChoice, index: number) => {
    const active = index === selected;
    return (
      <button
        key={`${choice.kind}-${choice.title}-${choice.audioFormat ?? ""}`}
        type="button"
        role="radio"
        aria-checked={active}
        onClick={() => onSelect(index)}
        className={clsx(
          "relative flex min-h-14 flex-col justify-center rounded-xl border px-3.5 py-2 text-left transition-colors",
          active
            ? "border-accent bg-accent-soft text-snow"
            : "border-edge bg-ink text-mist hover:border-fog hover:text-snow",
        )}
      >
        {active ? <Check className="absolute right-2.5 top-2.5 size-4 text-accent" aria-hidden /> : null}
        <span className="pr-6 font-semibold leading-snug">{choice.title}</span>
        {choice.detail ? <span className="text-sm leading-snug text-fog">{choice.detail}</span> : null}
        {choice.badge ? <span className="text-xs font-medium leading-snug text-amber">{choice.badge}</span> : null}
      </button>
    );
  };

  return (
    <div role="radiogroup" aria-label="Choose a format" className="flex flex-col gap-5">
      {videos.length > 0 ? (
        <div>
          <p className="mb-2 text-sm font-semibold text-snow">Video</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {videos.map((c) => renderChoice(c, choices.indexOf(c)))}
          </div>
        </div>
      ) : null}
      {audios.length > 0 ? (
        <div>
          <p className="mb-2 text-sm font-semibold text-snow">Audio only</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {audios.map((c) => renderChoice(c, choices.indexOf(c)))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
