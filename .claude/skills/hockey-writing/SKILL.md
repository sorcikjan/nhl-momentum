---
name: hockey-writing
description: Write or review hockey articles, data stories, Reddit/Bluesky posts or headlines for hockeymomentum.com in the house style. Use whenever drafting public text about players, games or stats, or a prompt that generates such text.
---

# Writing for momentum.

1. Read `docs/editorial/house-style.md` (the rules) and `docs/editorial/samples.md`
   (the target quality) before writing anything.
2. Get the facts as data first (game list with dates, opponents, results, the stat in
   question). Write only from that list. Re-count every total from it.
3. Write: headline → dek → lead → evidence → the other side → what to watch → data box.
4. Run the review checklist at the end of house-style.md and fix every miss before
   showing the text.
5. For prompts that generate articles (lib/ai.ts callers): include house-style.md's
   Voice, Facts, Numbers, Structure and Headlines sections and one sample as the example,
   and keep the score-feed fact check on the output.
