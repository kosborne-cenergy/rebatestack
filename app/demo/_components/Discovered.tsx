"use client";
import type { Report } from "@/lib/types";
import { discoveredCards } from "@/lib/ui/viewModel";

/** Live finds from the "discover" stage: official pages we have not verified. Links only, never counted. */
export function Discovered({ report }: { report: Report }) {
  const cards = discoveredCards(report);
  if (cards.length === 0) return null;
  return (
    <section aria-label="Found on official sites — not yet verified">
      <h2>Found on official sites — not yet verified</h2>
      <p className="subline">More pages on official sites that may list programs for you. They are not in your total.</p>
      <div className="grid">
        {cards.map((c) => (
          <article className="card" key={c.url}>
            <h3>{c.title}</h3>
            <div className="tags">
              <span className="tag info">{c.domain}</span>
            </div>
            {c.snippet && <p>{c.snippet}</p>}
            <p className="math">We haven&apos;t verified amounts or eligibility here yet — open to check.</p>
            <div className="acts">
              <a href={c.url} target="_blank" rel="noopener noreferrer">
                Open the official page
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
