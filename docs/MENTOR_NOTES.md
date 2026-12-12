# Mentor session notes (Build Day, 2026-12-12)

Summary of our conversation with a mentor, mapped to what we've built. ("Stability" / "Civility" in the raw transcript = Tavily.)

## What the mentor said → where it lives in our design
| Mentor point | Status in RebateStack |
|---|---|
| Customers are regular homeowners and landlords who don't use AI tools; they enter their property and a category, and see available grants/rebates and **who administers them** | PRD §0 (property owner or business owner; "who serves this ZIP" strip; every card names the agency) |
| The CPUC approves funds and passes them to utilities, cities or counties, so **the administrator depends on location** | Registry layers incl. `regulator` and `program_administrator` (PRD §4a, `data/ca-sources.json`) |
| List the **contractors each program approved**, since they're trained to submit applications | Program card: contractor rule + "Find an approved contractor" link to the program's own finder (PRD §6, X/A4) |
| Tavily's core use: agents hosted on people's behalf that search the web | Two loops: project agents + customer agents (PRD §0b) |
| Search spends time and tokens finding the right pages; **our edge is knowing which sources to watch** and keeping that list current | Known-source registry, no open-web search (PRD §7a) |
| Live search vs pre-built database vs hybrid; credits change monthly to quarterly, but funds can run out | `hybrid` default: index + live re-check before apply (PRD §7b, §11a) |
| Refresh on a schedule (e.g. weekly); in quiet hours agents discover new sources and regions | Project agent A1 Source Scout + refresh script (PRD §0b.3). Scheduling is post-hackathon |
| Use Tavily research + extract on a seed list of URLs to fill the database | A2 Index Builder (`/extract` on registry pages). `/research` is optional: it costs 4–250 credits per call |
| Start from the customer experience, then the data: how do we get it, how do users access it | PRD §0 then §0b |
| Narrow scope: California only | Done |

## New requirements from this session
1. **Address, not just ZIP (correctness).** One ZIP can include both a city and unincorporated county land (mentor's example: El Monte vs unincorporated LA County), and the administrators differ. **Rule:** when a ZIP is ambiguous, the app asks for the street address (or "inside city limits or unincorporated?") before naming city programs. Today, `placeForZip` flags ambiguous ZIPs (Lane B). The two demo ZIPs (Irvine 92618, Anaheim 92805) are inside city limits. Post-hackathon: geocode the address against city boundary polygons.
2. **More categories (roadmap, not today).** Appliances (e.g. refrigerator), roofing, plumbing, seismic retrofit / foundation straps. Today's goals stay heat pump · EV + charger · efficiency · solar + battery. Seismic is the natural next category (California runs a statewide retrofit grant program; verify it before adding).

## Open questions: our answers
**How often to refresh, and how to catch a program that runs out of funds right away?**
- Full registry refresh + index rebuild: **weekly**, since credits and program rules change monthly to quarterly.
- Announcement watch (CPUC decisions, air district boards, program news pages): **daily**, restricted to registry domains. It's cheap and catches new and reopened programs.
- Out of funds: we can't poll thousands of pages every second, and we don't need to. The **live re-check at query time** reads the matched program pages right then (3–8 pages, ~2–4 credits), so the person sees "re-checked live 12 s ago" before they apply. Programs that publish a budget page (e.g. TECH's budget report) get a funds-left meter.

**Organize sources by city, by utility, or by the promoting agency?**
- **By administrator (the agency that runs the program and pays the money)** as the primary key, because that's who the customer applies to. Each administrator carries its **coverage**: statewide, counties, cities, or a utility service territory.
- A customer query **joins location to coverage**: address → city/unincorporated + county + electric/gas utility + air district → every administrator covering any of those. So city, utility and agency aren't competing choices: the administrator is the record, and location is the lookup.
