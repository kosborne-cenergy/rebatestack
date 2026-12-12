# Lane F graphics

```tsx
import { Wordmark, LevelBadge, StatusBadge, statusFor, MoneyStack } from "@/components/graphics";

<Wordmark height={32} />                                  // header logo
<LevelBadge level={program.level} size="sm" />           // Federal · State · CPUC · County · City · Utility · Air district
<StatusBadge status={statusFor(program.status)} />       // Open · Excluded / conflict · Closed / ended · New · Re-checked live ✓
<MoneyStack by_level={report.by_level} total={report.total} />
```

Colors live in `tokens.ts` and match the `/demo` palette. Favicon: `app/icon.svg`. Static logo files: `public/brand/logo.svg`, `public/brand/mark.svg`. Generic icons only, no agency or utility logos.
