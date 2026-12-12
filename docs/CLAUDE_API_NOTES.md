# Claude API notes for RebateStack (read 2026-12-12 from platform.claude.com docs)

Test every snippet with one real call. The Next.js wiring here is ours, not copied from Anthropic's docs.

## Structured output → `Program[]` (Lane C)
- Use `client.messages.parse()` with **`output_config: { format: zodOutputFormat(Schema) }`** and read `res.parsed_output`. The older `output_format` param is deprecated. Source: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
- `import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod"`. It validates locally too, including min/max, which the API strips.
- Schema limits: `additionalProperties: false` is required. No `oneOf`, no recursion, no numeric/string length constraints. Keep the schema small: there are grammar limits (~24 optional params, 16 union-type params). Enum casing can drift, so normalize in code.
- If `stop_reason === "max_tokens"` the output may not match the schema. Retry with a higher `max_tokens`.

```ts
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
const client = new Anthropic(); // ANTHROPIC_API_KEY

const Out = z.object({ programs: z.array(z.object({ name: z.string(), /* ... */ })) });

export async function facts(pagesMarkdown: string) {
  const res = await client.messages.parse({
    model: "claude-sonnet-5-5",
    max_tokens: 8000,
    system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: pagesMarkdown }],
    output_config: { format: zodOutputFormat(Out) },
  });
  if (res.stop_reason === "max_tokens") throw new Error("truncated");
  return res.parsed_output;
}
```

## Models and thinking
- `claude-sonnet-5-5` ($2/$10 per MTok) and `claude-haiku-5-5` (from $0.10/$0.50). Both have 1M context and 128K max output. Source: https://platform.claude.com/docs/en/models/overview
- Thinking is **adaptive only**: `thinking: { type: "adaptive", display: "summarized" }`. `budget_tokens` returns a 400 on 5.x models. The docs say grammar constraints apply only to the final answer, so thinking plus structured output should work. Verify with one call. Thinking costs output tokens and latency, so for the demo try it off first.

## Shared limits: one org, five people
- **Rate limits are per organization, not per key.** On the Start tier, Sonnet 5.5 and Haiku 5.5 each get 4,000 RPM, 2M input TPM and 400K output TPM. A new org may start lower (Evaluation tier). Source: https://platform.claude.com/docs/en/api/rate-limits
- **Monthly spend cap** ($500 Start / $1,000 Build). Once hit, you get a 429 with no `retry-after`. Check the Console before the demo.
- If each teammate uses their own Anthropic org/key, limits are separate. The demo laptop uses one key.
- SDK retries 429/5xx twice by default (`maxRetries`).

## Prompt caching
- Cache the big system prompt: `cache_control: { type: "ephemeral" }` (5 min TTL). Minimum 512 tokens, or it is silently not cached. Check `usage.cache_read_input_tokens`.

## Never in the browser
- All calls go in route handlers or `lib/` with `import "server-only"`. The SDK refuses browser use unless `dangerouslyAllowBrowser` is set, so never set it.
