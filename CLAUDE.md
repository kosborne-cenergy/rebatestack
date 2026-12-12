# RebateStack — rules for every Claude Code session on this repo

Five people build this in parallel, each with their own Claude. These rules keep us from stepping on each other.

## Read first
`docs/PRD.md` (what we build) · `docs/WORKPLAN.md` (who owns what) · `lib/types.ts` (the contracts).

## Ownership
- Ask the human which lane (A–E) they own. Edit **only** that lane's files (table in WORKPLAN.md).
- Need a change in another lane's file or in `lib/types.ts`? Tell the human to raise it with that owner or in the lane's GitHub issue. Don't make the edit yourself.
- Never reformat or "clean up" files you don't own.

## Git
- Work on a branch `lane-<x>/<short-desc>`. Open small PRs to `main` and link the lane's issue (`Part of #N`). Lane A merges.
- Never force-push `main`. Never commit `.env*`, API keys or `node_modules/`.
- `git pull --rebase origin main` on your own branch before opening a PR, and fix your own conflicts.

## Code
- TypeScript, Next.js App Router. All Tavily and Anthropic calls are server-side only (route handlers / `lib/`), never in client components.
- Models: `claude-haiku-5-5` for ranking, `claude-sonnet-5-5` for fact extraction. Keys come from `process.env.TAVILY_API_KEY` / `process.env.ANTHROPIC_API_KEY`.
- Every external call gets a timeout. A failure becomes an `error` or `url ok:false` event, never a thrown error that kills the run.
- The model reads and quotes. **Code** does all arithmetic and stacking. A dollar amount enters the total only if its quote is verified on its page.
- Develop against `fixtures/` (real recorded responses) so you don't burn credits on every save.

## Done = demo-ready
Before saying a task is done, run it against at least one demo ZIP fixture and show the output. After 4:00 on the clock, only demo-blocking fixes.
