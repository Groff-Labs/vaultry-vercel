const STEPS = [
  { title: 'Photo', body: "One item, or a vehicle's VIN plate, taken with your phone or chosen from a file." },
  { title: 'AI proposes', body: 'A vision model reads the item and suggests the catalog fields.' },
  { title: 'You check', body: 'Edit anything that looks wrong. Fields it guessed are marked.' },
  { title: 'Saved to Vaultry', body: 'Only when you press Save, with your photo attached.' },
];

/** The flow in four steps, plus what the AI does not do. Static: part of the prerendered shell. */
export function HowItWorks() {
  return (
    <section aria-labelledby="how-it-works" className="space-y-4">
      <h2 id="how-it-works" className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
        How it works
      </h2>
      <ol className="grid gap-3 sm:grid-cols-4">
        {STEPS.map((step, i) => (
          <li key={step.title} className="rounded-lg border border-border bg-bg-secondary p-4">
            <p className="text-xs font-semibold text-link">Step {i + 1}</p>
            <p className="mt-1 font-medium">{step.title}</p>
            <p className="mt-1 text-sm text-text-secondary">{step.body}</p>
          </li>
        ))}
      </ol>
      <p className="text-sm text-text-secondary">
        The AI never saves anything on its own, and a grade it suggests is only an estimate for you to confirm.
      </p>
    </section>
  );
}
