// Lane D: ordered claim steps for the programs in the stack. Pure function, no network.
// Order: gas/propane rule → landlord sign-off → reservations / pre-approval → contractor →
// permit → install → photos and documents → who files where by when.
import type { Program, RunInput } from "./types";

const GAS_RULE = /gas or propane/i;

function host(url?: string): string | null {
  if (!url) return null;
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

const FILER: Record<Program["application"]["who_submits"], string> = {
  customer: "You apply",
  contractor: "Your contractor applies",
  either: "You or your contractor apply",
  unknown: "You or your contractor apply (the page does not say who)",
};

/** Steps for a stack, in the order a customer has to do them. `warnings` lines are folded into the contractor step. */
export function buildChecklist(stack: Program[], input: RunInput, warnings: string[] = []): string[] {
  const steps: string[] = [];
  if (stack.length === 0) return steps;

  // 1. Gas/propane replacement rule (GO ZERO pays nothing for a heat pump that only replaces an AC).
  for (const p of stack) {
    const ev = p.evidence.find((e) => (e.field === "eligibility" || e.field === "equipment") && GAS_RULE.test(e.quote));
    if (ev) steps.push(`Confirm you are replacing gas or propane equipment. ${p.name}: "${ev.quote}"`);
  }

  // 2. Leased business space.
  if (input.applicant === "business_owner" && input.property_type === "commercial")
    steps.push("If you lease the space, get the landlord's written sign-off before any work starts.");

  // 3. Reservations / pre-approval.
  const pre = stack.filter((p) => p.requires_preapproval);
  if (pre.length) steps.push(`Reserve funds or get pre-approval before you buy or install: ${list(pre.map((p) => p.name))}.`);

  // 4. Contractor that every program accepts.
  const approved = stack.filter((p) => p.contractor.required === "approved_list");
  const licensed = stack.filter((p) => p.contractor.required === "licensed_any");
  const finders = stack.filter((p) => p.contractor.finder_url).map((p) => `${p.name}: ${p.contractor.finder_url}`);
  let contractor: string;
  if (approved.length)
    contractor = `Hire a contractor on the approved list of ${list(approved.map((p) => p.name))}${licensed.length ? ", who is also licensed" : ""}.`;
  else if (licensed.length) contractor = "Hire a licensed contractor.";
  else contractor = "Hire a licensed contractor, and confirm each program's contractor rule before you sign.";
  if (finders.length) contractor += ` Contractor lists: ${finders.join("; ")}.`;
  const diff = warnings.filter((w) => w.startsWith("Different contractor rules"));
  if (diff.length) contractor += " " + diff.join(" ");
  steps.push(contractor);

  // 5. Permit.
  const permit = stack.filter((p) => p.application.documents.some((d) => /permit/i.test(d)));
  steps.push(
    permit.length
      ? `Have your contractor pull the permit and get it finalized: ${list(permit.map((p) => p.name))} ${permit.length > 1 ? "require" : "requires"} it.`
      : "Have your contractor pull any permit your city requires.",
  );

  // 6. Install, with any install-date window.
  const installWindows = stack
    .filter((p) => p.application.window && /install/i.test(p.application.window))
    .map((p) => `${p.name}: ${p.application.window}`);
  steps.push(installWindows.length ? `Install the equipment (${installWindows.join("; ")}).` : "Install the equipment.");

  // 7. Photos and documents.
  const docs = [...new Set(stack.flatMap((p) => p.application.documents))];
  if (docs.some((d) => /photo/i.test(d))) steps.push("Photograph the old unit and its model and serial numbers before it is removed.");
  if (docs.length) steps.push(`Keep these documents: ${list(docs)}.`);

  // 8. Who files where by when.
  for (const p of stack) {
    const where = host(p.application.portal_url);
    const when = p.application.window && !/install/i.test(p.application.window) ? ` ${p.application.window}` : "";
    const deadline = p.deadline ? ` (deadline ${p.deadline})` : "";
    steps.push(`${FILER[p.application.who_submits]} to ${p.agency} for ${p.name}${where ? ` at ${where}` : ""}${when}${deadline}.`);
  }
  return steps;
}
