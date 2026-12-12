// Lane C. Pick the best 10-14 candidate URLs to read (claude-haiku-5-5). Falls back to a keyword score if the model fails.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { RANK_SYSTEM } from "../prompts/rank";
import type { CandidateUrl, RunInput } from "./types";

export const RANK_MODEL = "claude-haiku-5-5";
const TIMEOUT_MS = 12_000;
const MAX_PICK = 14;

const Out = z.object({ picks: z.array(z.number()) });

/** Cheap, offline ranking used when there are few candidates or the model call fails. */
export function heuristicRank(candidates: CandidateUrl[], input: RunInput, max = MAX_PICK): CandidateUrl[] {
  const goalWords: Record<RunInput["goal"], string[]> = {
    heat_pump: ["heat-pump", "heatpump", "heat pump", "hvac", "heating", "cooling", "water-heater", "go-zero", "heehra", "tech"],
    ev: ["ev", "electric-vehicle", "charger", "charging"],
    smb_efficiency: ["efficiency", "induction", "insulation", "water heater", "panel", "appliance"],
    solar_battery: ["solar", "battery", "storage", "sgip"],
  };
  const score = (c: CandidateUrl) => {
    const s = `${c.url} ${c.title ?? ""}`.toLowerCase();
    let n = 0;
    for (const w of goalWords[input.goal]) if (s.includes(w)) n += 3;
    for (const w of ["rebate", "incentive", "eligib", "apply", "application", "guideline", "faq", "status", "reserved", "funding"]) if (s.includes(w)) n += 2;
    for (const w of ["news", "press", "blog", "event", "careers", "board", "agenda"]) if (s.includes(w)) n -= 3;
    if (/\.pdf($|\?)/.test(s)) n -= 1;
    return n;
  };
  return [...candidates].sort((a, b) => score(b) - score(a)).slice(0, max);
}

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 1 }));

/** Returns 10-14 candidates in reading order. Never throws: on any failure it returns the keyword ranking and calls onError. */
export async function rankUrls(candidates: CandidateUrl[], input: RunInput, onError?: (msg: string) => void): Promise<CandidateUrl[]> {
  const unique = [...new Map(candidates.map((c) => [c.url, c])).values()];
  if (unique.length <= MAX_PICK) return heuristicRank(unique, input, unique.length);
  const list = unique.map((c, i) => `${i}. ${c.url}${c.title ? ` | ${c.title}` : ""} | ${c.agency}`).join("\n");
  try {
    const res = await anthropic().messages.parse({
      model: RANK_MODEL,
      max_tokens: 400,
      system: RANK_SYSTEM,
      messages: [
        {
          role: "user",
          content: `ZIP ${input.zip}. Goal: ${input.goal}. Applicant: ${input.applicant}. Property: ${input.property_type}. Tier: ${input.tier}.\n\nCandidates:\n${list}\n\nReturn the indexes of the 10-14 best pages, best first.`,
        },
      ],
      output_config: { format: zodOutputFormat(Out) },
    });
    const picks = [...new Set(res.parsed_output?.picks ?? [])].filter((i) => Number.isInteger(i) && i >= 0 && i < unique.length);
    if (picks.length < 3) throw new Error("rank: too few picks");
    return picks.slice(0, MAX_PICK).map((i) => unique[i]);
  } catch (err) {
    onError?.(`URL ranking fell back to keyword order: ${err instanceof Error ? err.message : String(err)}`);
    return heuristicRank(unique, input);
  }
}
