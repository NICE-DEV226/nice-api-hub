interface FileLinkHintProps {
  href: string;
}

/**
 * Fallback for browsers that ignore a download started from a hidden frame (some in-app browsers):
 * the same signed link, opened in its own tab, where the browser's normal download handling applies.
 */
export function FileLinkHint({ href }: FileLinkHintProps) {
  return (
    <p className="mt-2 text-center text-xs text-fog">
      Nothing happened?{" "}
      <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">
        Open the file link
      </a>
      .
    </p>
  );
}
