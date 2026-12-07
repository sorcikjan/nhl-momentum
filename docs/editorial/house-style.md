# momentum. house style

How hockeymomentum.com writes. One source for three uses: the prompt for generated
articles (lib/ai.ts callers), the `hockey-writing` skill when Claude writes by hand
(Reddit, Bluesky, manual articles), and the reviewer's checklist.

Agreed direction (2026-12-02): data stories — a player against his own normal — written
as short articles that can live on Google Discover, Reddit and the site. Reputation first:
a wrong fact in public is worse than no article.

## Who we write for

A North American hockey fan on a phone, between other things. Knows the players, not
the analytics. Reads the headline, maybe the first two sentences, then decides.
A second reader is the stats fan who will check our numbers. Write for the first,
never give the second a reason to stop trusting us.

## Voice

- A beat writer who has the numbers: plain, specific, calm. Not a hype account, not a
  stats paper.
- Short sentences. Active voice. One idea per sentence.
- The number does the shouting. No "incredible", "insane", "on fire", "absolute",
  "must-see", "shocking".
- No hedging filler: "it seems", "arguably", "it's worth noting", "interestingly".
- No AI tells: "In the world of hockey", "Let's dive in", "a testament to", "showcases",
  "navigating", "In conclusion", rhetorical questions as openers, lists of three
  adjectives.
- American English and hockey usage: "ice time", "power play", "save percentage",
  "point streak", "four straight games", team city or nickname ("Buffalo", "the Sabres").

## The one rule about facts

**Write only what the data shows.** Every number, date, opponent and result comes from
the input the article was given. Never add:

- reasons we don't have: injuries, line changes, linemates, coach decisions, contracts,
  trade rumors, "he's been working on his shot";
- quotes from anyone;
- comparisons to other players or past seasons that aren't in the input;
- predictions stated as fact. "If it holds" is fine; "he'll keep scoring" is not.

What we can say about *why* is only what the numbers show side by side: minutes went
up and points followed; shots stayed the same and goals stopped. Let the reader draw
the conclusion. "Buffalo has handed him five more minutes a night" is a fact.
"Buffalo has lost faith in…" is not.

## Numbers

- Every number gets a comparison: his own normal first (that is the story), then the
  league or his team when the input has it. No bare numbers.
- Formats: ice time `18:33`; points `6 points in 5 games`; per game `1.2 a game`
  (not "1.2 PPG"); save percentage `.940` (three decimals, no leading zero, no %);
  goals-against average `1.40`.
- Spell out what an abbreviation means the first time, or don't use it. No "TOI",
  "PPG", "SV%", "GAA", "P/60" in body text.
- Round once, in the reader's favor: "five more minutes" for 4:57.
- Dates as "Nov. 21", never "11-21". Days of the week only if the input gives them.
- **Lead with numbers a casual fan already understands; Heat supports** (agreed
  2026-12-07). Readers from Google Discover don't know Heat, so the headline, dek, lead
  and hero graphic use goals, points, shots, shooting percentage, ice time and "a point
  every 12 minutes on ice" (Heat's own input, said plainly). Heat appears once, after
  the facts, with a one-line explanation and a link to /about#heat, never in the
  headline.

## Structure (article, 220–380 words)

1. **Headline**, 55–75 characters. Player name + the concrete change, with a number.
   It must be true on its own: someone who only reads the headline learns a fact.
2. **Dek** (one sentence, 140–160 characters). Doubles as the meta description. Adds
   the second number, not a repeat.
3. **Lead paragraph** (2–3 sentences): the change, with both numbers. Who, what, since when.
4. **The evidence** (1–2 paragraphs): the games that show it — opponents, dates,
   results. Pick the 2–3 games that carry the story; don't list all of them.
5. **The other side** (1 paragraph): what doesn't fit — a team losing anyway, a weak
   baseline, a small sample. This is where trust is earned.
6. **What to watch** (1–2 sentences): the next thing that would confirm or end it,
   stated as a condition, not a prediction.
7. **Data box** (not prose): the before/after numbers in 2–4 lines, plus "Through
   <date>. Source: NHL game data."

## Headlines: what Discover rewards and what gets a site demoted

Do:
- "Jiří Kulich is getting 5 more minutes a night — and scoring with them"
- "Andrei Vasilevskiy has allowed 7 goals in his last 5 starts"

Never:
- Questions: "Is this the end for …?"
- Withheld information: "You won't believe what … did", "Here's why …"
- Superlatives the data doesn't prove: "best", "hottest in the league" (unless it is,
  from the input's league ranking).
- ALL CAPS words, emoji, exclamation marks.
- A headline the article doesn't fully back up.

## Names and accents

Full name with accents on first mention (Jiří Kulich, Alexis Lafrenière), last name
after. Team by city or nickname, not abbreviation, in prose. Abbreviations are fine in
the data box.

## Small samples

Five games is a small sample, and we say so once, plainly, in "the other side":
"five games is a short stretch". Never "small sample size" jargon, never three warnings.

## Reddit and social versions

Same facts, shorter: a title (the headline, can be more conversational), 3–6 sentences
with the numbers, the chart image, no link in the post body. No self-promotion lines.
End with a genuine question only if we'd actually like the answer.

## Review checklist (before anything is published)

- [ ] Every number traces to the input. Re-count totals from the game list.
- [ ] No reason, quote, injury or line change that isn't in the input.
- [ ] Headline is true on its own and has a number.
- [ ] Headline, dek, lead and hero use plain stats; Heat only as support, explained.
- [ ] Every number has a comparison.
- [ ] No banned words (Voice) and no unexplained abbreviations.
- [ ] Names spelled with accents; team names correct for this season.
- [ ] "The other side" exists.
- [ ] 220–380 words.
