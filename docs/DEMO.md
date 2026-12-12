# RebateStack: 2-minute demo script

Trimmed from `docs/SUBMISSION.md` §6. Spoken text is about 215 words. Numbers on screen come from the app; read the total off the screen and don't say a figure from this page. **Re-check `docs/VERIFIED_FACTS.md` before recording.**

**If the live run fails or takes more than 25 s → flip the toggle to Cached and keep talking. It replays the recorded run instantly.**

---

**0:00 to 0:15, the pain**
"California heat pump rebates are spread across a dozen agencies. Some ran out, some came back, and some pages still advertise money that's gone. Most people find out after they've paid."

**0:15 to 0:30, the input**
"I'm a homeowner in Anaheim, 92805, replacing a gas furnace and AC with a heat pump. ZIP, heat pump, homeowner, Run."

**0:30 to 1:00, the total**
"An answer comes straight from our index. On the left, Tavily re-reads each official page live, and each card turns green when its page confirms it. Here's my total. Anaheim's utility pays two hundred dollars a ton. GO ZERO adds more because I'm replacing a gas furnace."

**1:00 to 1:15, the traps and the proof**
"Below are the traps. HEEHRA is fully reserved and the federal tax credit has ended, so neither one counts. Every number has a source: I click this one, and it's the same sentence on Anaheim's own page."

**1:15 to 1:45, the neighbor**
"Now Irvine, 92618. Same county and same air district, but a different utility. The Anaheim rebate is gone. SCE's factsheet still advertises a thousand-dollar heat pump rebate, but TECH's own pages say that offer only covers the San Fernando Valley. So we don't count it."

**1:45 to 2:00, why it matters**
"A chatbot's knowledge stops at a date, and these programs change monthly. Tavily reads the official pages today, Claude quotes them word for word, and our code checks every quote and does the math."

---

Expected on screen (from `fixtures/answer-key/`): Anaheim $1,600 (APU $600 at 3 tons + GO ZERO $1,000) · Irvine $1,000 (GO ZERO only, SCE/TECH trap excluded).
