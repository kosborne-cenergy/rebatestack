# Deploy RebateStack to Vercel

Run these in **PowerShell**, from the repo folder, one block at a time. You sign in and paste keys yourself; keys go only into the hidden Vercel prompt, never into chat or a file.

## 1. Install the Vercel CLI (once)

```powershell
npm i -g vercel
```

## 2. Sign in

```powershell
vercel login
```

Pick your sign-in method and finish it in the browser.

## 3. Link this folder to a Vercel project

```powershell
vercel link
```

Answer the prompts: your scope, "Link to existing project?" No (first time), project name `rebatestack`, directory `./`. Vercel detects Next.js; keep the default build settings.

## 4. Add the two API keys (production)

```powershell
vercel env add TAVILY_API_KEY production
```

```powershell
vercel env add ANTHROPIC_API_KEY production
```

Each command asks for the value at a hidden prompt. Paste the key there and press Enter.

## 5. Deploy

```powershell
vercel --prod
```

The last lines print the production URL, e.g. `https://rebatestack-xxxx.vercel.app`. Use it as `<url>` below.

## 6. Smoke test the live deployment

```powershell
npm run acceptance -- --base https://<url>
```

```powershell
npm run ui-smoke -- --base https://<url>
```

A quick manual check: open `https://<url>/api/analyze?zip=92805&mode=cached` in the browser; events should appear one by one (cached replay, no API spend).

## Optional environment variables

Add any of these the same way (`vercel env add <NAME> production`), then run `vercel --prod` again so they take effect.

| Name | Default | What it does |
| --- | --- | --- |
| `RUN_MODE` | `hybrid` | `index` (no live Tavily calls), `live`, or `hybrid` |
| `TAVILY_RUN_CAP` | `6` | Max Tavily credits per run |
| `TAVILY_DAILY_CAP` | `1500` | Max Tavily credits per day (see note below) |
| `TAVILY_BUILD_CAP` | `200` | Max credits for index builds |
| `RECHECK_TTL_MIN` | `30` | Minutes a page re-check result is reused |

**`RECORD_RUNS` must stay unset in production.** It records runs for offline replay; on Vercel the recording goes to the function's temp folder and is thrown away, so it only adds work.

## How the app behaves on Vercel

- **Filesystem:** the deployment is read-only except the temp folder. The credit ledger goes to the temp folder on Vercel (or wherever `LEDGER_PATH` points); if a write ever fails, credits are kept in memory and the request carries on. Recording writes never throw.
- **Daily cap is per warm instance.** The temp folder is not shared between function instances and is wiped on cold start, so `TAVILY_DAILY_CAP` is best-effort in production. For the demo, keep `TAVILY_RUN_CAP` low and watch the Tavily dashboard.
- **Cached replays are bundled.** `fixtures/runs/*.jsonl`, `fixtures/raw/core-pages-extract.json` and `data/registry-pages/*.json` are traced into the `/api/analyze` function (`outputFileTracingIncludes` in `next.config.ts`), so `mode=cached` works with no keys.
- **Streaming:** `/api/analyze` streams Server-Sent Events (`Cache-Control: no-cache, no-transform`), and `export const maxDuration = 60` in the route sets the function limit to 60 seconds.

## Hobby plan limits that matter here

- Function duration: the route asks for 60 s. Confirm the Hobby maximum at vercel.com/docs/functions/limitations before the demo; if Vercel rejects or caps it, the build log says so. A live run that goes past the limit is cut off mid-stream; `mode=cached` takes about a second.
- Hobby is for non-commercial use; a hackathon demo fits.
- Bandwidth and invocation quotas are generous for a demo but are shared across all your Hobby projects.
- Check the current numbers at vercel.com/docs/limits before relying on them.

## If something goes wrong

- `vercel logs https://<url>` shows the function logs (look for `[budget]` or `[cache]` warnings).
- A key typo: `vercel env rm TAVILY_API_KEY production`, add it again, then `vercel --prod`.
- Roll back: in the Vercel dashboard, Deployments, pick the previous one, "Promote to Production".
