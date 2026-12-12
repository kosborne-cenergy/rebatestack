# California rebate finder (UI prototype)

A single-page prototype for homeowners, renters and landlords in California. Enter a property address, pick what you want to upgrade (appliances, heating and cooling, water heater, solar and battery, insulation and roof, EV charging, earthquake retrofit, or income-based free upgrades), and see which utility, regional, local and state programs apply, who runs each one, whether money is still available, and which certified contractors you can use.

Open `index.html` in a browser. No build step, no server, no API keys.

## The three tabs

- **Find rebates**: address lookup, "this home is" (own / rent / rent it out) and upgrade category. Results split into what you can apply for, what your landlord or tenants can apply for, and programs that are closed or not open yet.
- **My applications**: each rebate you've started, a status timeline (drafted, submitted, under review, more info requested, approved), and what the program needs from you.
- **Contractor portal**: a view for program-certified installers listing every job by stage, with document checklists, history and resubmit actions. Includes a demo-only control to act as the program administrator.

## Sample data

The address lookup only knows a few sample places (City of Los Angeles, East LA and nearby unincorporated LA County, El Monte, and San Rafael / Marin County). Addresses, people, contractors and applications are samples. Program names, administrators and links come from the seed source list below, checked December 12, 2026. Changes are saved in the browser's localStorage only.

## Files

- `index.html`: the prototype page.
- `PLAN.md`: the hackathon plan, including the eligibility and payout table per program.
- `art/approval-cadence.html` and `art/approval-cadence.png`: infographic of how rebate programs approve contractors (rolling, re-certified yearly) and retailers (yearly sign-up), and why the app re-checks contractor lists weekly.
- `program-eligibility-and-values.csv`: eligibility rules (income test, other rules) and consumer dollar values for 12 programs, with contractor rule, status and source URL. Same data as the table in PLAN.md.
- `california-rebate-sources.csv`: seed list of California rebate sources (program, administrator, type, territory, categories, contractor list, status, URL) used to build the program cards.

## Plan

[PLAN.md](PLAN.md): user experience, data pipeline, architecture, demo scope, who qualifies and what each program pays, and the starter source list. Exported from the live plan doc (https://claude.ai/artifact/ANVFzBFR26THvN3red8Umm) on Dec 12, 2026.
