const STEPS = [
  {
    title: "Paste the link",
    text: "Copy the address of a public video or song from your phone or computer.",
  },
  {
    title: "Pick a quality",
    text: "Choose a video size, or audio only. Separate sound and picture are merged for you.",
  },
  {
    title: "Download",
    text: "The file goes straight to your device. No ads, no redirects.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto w-full max-w-3xl scroll-mt-16 border-t border-edge-soft px-4 py-12 sm:py-16">
      <h2 className="text-balance text-2xl font-bold tracking-tight text-snow sm:text-3xl">
        Three steps, nothing else
      </h2>
      <ol className="mt-8 grid gap-8 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <span className="font-mono text-sm font-bold text-accent">{i + 1}</span>
            <h3 className="mt-1 text-lg font-semibold text-snow">{s.title}</h3>
            <p className="mt-1.5 text-pretty text-fog">{s.text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-10 max-w-prose text-pretty text-mist">
        nah is open source. You can{" "}
        <a
          href="https://github.com/NICE-DEV226/nice-api-hub"
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
        >
          run your own copy
        </a>{" "}
        or use the command-line app instead of the website.
      </p>
    </section>
  );
}
