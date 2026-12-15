# Evals: field accuracy and cost per item

This folder measures how well Snap reads a coin, a card, a comic or a book from a photo, and what each item costs. It runs the app's own `classifyPhoto` and extract functions (`lib/ai/vision.ts`), so it tests the same prompts, schemas and AI Gateway options production uses.

```bash
pnpm tsx --env-file=.env.local evals/run-evals.mts                                         # default: Sonnet 5.5
SNAP_EXTRACT_MODEL=anthropic/claude-haiku-5.5 pnpm tsx --env-file=.env.local evals/run-evals.mts
EVAL_ONLY=comic-,book- pnpm tsx --env-file=.env.local evals/run-evals.mts                    # only files starting with these
```

Each run is paid (about $0.36 on Sonnet for all 36 photos, $0.06 on Haiku) and writes `results/<model>.json` with every prediction, cost and latency. A run with `EVAL_ONLY` writes `results/<model>.only-<prefixes>.json` instead, so it never replaces a full run.

## Method

- **Photos:** 18 public-domain images in `photos/` (11 US coins, 7 T206 baseball cards), each downloaded from its original source and resized to 1600 px, the size Snap uploads. Sources and licenses: [photos/SOURCES.md](photos/SOURCES.md).
- **Steps:** classify always runs on Haiku 5.5. Extract runs on the model under test, with the expected kind's schema even if classify were wrong, so the two steps are scored on their own.
- **Cost:** the real cost of every call, read back from AI Gateway (`gateway.getGenerationInfo`), not estimated from token prices. Cost per item is classify plus extract.
- **Latency:** classify plus extract, measured in the client, three photos at a time.

## Labels

`labels.json` holds the ground truth. Each value comes from looking at the photo, then checking it against the source's title; the title alone can be wrong or incomplete (the 1909 cent's "VDB" initials are visible on the photo but not in its title).

- A value the photo can't show is labeled null, and only null scores as correct. The 1932 quarter and the 1964 half are obverse-only photos, so their mint mark (on the reverse) is null; the Silver Eagle photo is reverse-only, so its year is null. These test the prompt's rule to leave a field empty rather than guess.
- Grade is not scored: it is an estimate a person confirms in the app, and no single answer is right.
- Card years accept 1909 to 1911, the span of the T206 issue.
- Accepted alternatives are listed where collectors use more than one name ("Rube Waddell" or "George Waddell").

Fields scored: coins: denomination, year, mint mark, series (44 values). Cards: player, set, brand, year (28 values).

## Scoring rules

| Rule | Correct when |
|---|---|
| `equals` | The prediction equals the label after trimming and case-folding; numbers compare as numbers |
| `oneOf` | The normalized prediction equals an accepted value or contains one as whole words |
| `contains` | The normalized prediction contains every listed piece ("morgan" in "Morgan Dollar") |
| `cents` | The denomination parses to the labeled value in cents |
| `range` | An integer within the bounds |
| `null` | The prediction is null, empty, or "none" |

Normalizing means lowercase, punctuation to spaces, single spaces, so `Frank "Home Run" Baker` reads as `frank home run baker`. The denomination parser accepts `$1`, `$1.00`, `One Dollar`, `$2.50`, `2 1/2 dollars`, `2½ dollars`, `1 cent`, `1c`, `Five Cents`, `One Dime`, `Quarter Dollar`, `Half Dollar`, `Quarter Eagle`, `nickel` and `penny`. In practice all three models wrote denominations the same way (`$1`, `$2.50`, `1 cent`, `25 cents`), so the parser is a safety net.

## Results (2026-12-15)

| Extract model | Classified | Coin fields | Card fields | All fields | Cost per item | Latency |
|---|---|---|---|---|---|---|
| `anthropic/claude-sonnet-5.5` (default) | 18/18 | 44/44 | 28/28 | **100%** | $0.0096 | 3.4 s |
| `anthropic/claude-haiku-5.5` | 18/18 | 44/44 | 22/28 | 91.7% | **$0.0014** | 5.7 s |
| `google/gemini-3.7-flash` (fallback) | 18/18 | 44/44 | 28/28 | **100%** | $0.0038 | 5.9 s |

Per field (correct out of total):

| Field | Sonnet | Haiku | Gemini |
|---|---|---|---|
| coin denomination | 11/11 | 11/11 | 11/11 |
| coin year | 11/11 | 11/11 | 11/11 |
| coin mint mark | 11/11 | 11/11 | 11/11 |
| coin series | 11/11 | 11/11 | 11/11 |
| card player | 7/7 | 7/7 | 7/7 |
| card set | 7/7 | 4/7 | 7/7 |
| card brand | 7/7 | 5/7 | 7/7 |
| card year | 7/7 | 6/7 | 7/7 |

Classify costs about $0.0005 a photo and takes about one second on its own. No run hit an error or needed the Gateway fallback.

## Comics and books (2026-12-15)

Added with the comic book and book types: 8 more public-domain photos, 4 Golden Age comic covers (Fawcett and Fiction House, 1940 to 1943) and 4 books (three covers and one title page, 1851 to 1925). Sources: [photos/SOURCES.md](photos/SOURCES.md). These ran on their own (`EVAL_ONLY=comic-,book-`); the Sonnet run also re-ran the Morgan dollar as a regression check, and it scored 4 of 4.

- **Fields scored:** comics: series, issue number, publisher, year (16 values). Books: title, author, publisher, year, and ISBN (20 values).
- **Labels:** like the T206 cards, a value collectors know for that exact item counts even when it isn't printed. Two examples: Whiz Comics #2 prints no issue number and is labeled "2" (some catalogs list it as "1", which is also accepted), and the Wings Comics cover prints "Sept." but no year, so it is labeled 1940. Every book here predates ISBNs, so ISBN is labeled null and only an empty answer scores: this tests that the model never invents one.

| Extract model | Classified | Comic fields | Book fields | All fields | Cost per item | Latency |
|---|---|---|---|---|---|---|
| `anthropic/claude-sonnet-5.5` (default) | 8/8 | 16/16 | 18/20 | 94.4% | $0.0109 | 4.7 s |
| `anthropic/claude-haiku-5.5` | 8/8 | 15/16 | 19/20 | 94.4% | **$0.0016** | 6.5 s |
| `google/gemini-3.7-flash` (fallback) | 8/8 | 16/16 | 18/20 | 94.4% | $0.0041 | 6.7 s |

- **The Wizard of Oz cover is the hard one.** It prints only the title and the author and illustrator. Sonnet and Gemini left publisher and year empty rather than guess, and Haiku left publisher empty. The label says George M. Hill, 1900, because the photo is that first-edition binding, but an empty field is a fair answer for a person to fill in.
- **Haiku's one wrong value:** Fight Comics #29 as 1944. The cover says "Dec." and the issue is dated December 1943.
- **No model invented an ISBN.** All 12 answers for the four books were empty.
- **Classify sorted all 8 correctly** into comic_book or book, with the classify prompt now listing five choices.

## Stamps and bullion (2026-12-15)

Added with the stamp and bullion types: 10 more photos. Five stamps (Penny Black, 1847 Franklin 5c, 1851 Canada 3d beaver, the 1918 Inverted Jenny, the 1947 centenary 3c), and five photos of three silver and gold bars: two Goldas bars in their assay cards, each shot front and back, and a Johnson Matthey 500 g bar. Public domain or CC0; sources in [photos/SOURCES.md](photos/SOURCES.md). These ran on their own (`EVAL_ONLY=stamp-,bullion-`).

- **Fields scored:** stamps: country, year, denomination, perforation, and the Scott number for the Inverted Jenny (21 values). Bullion: metal, form, weight, unit, fineness and refiner (29 values; the back of the 50 g card shows no fineness, so it isn't scored there).
- **Weight is scored as stamped** (500 and "g"), because the model reads the stamp and Snap converts to Vaultry's troy ounces in code.

| Extract model | Classified | Stamp fields | Bullion fields | All fields | Cost per item | Latency |
|---|---|---|---|---|---|---|
| `anthropic/claude-sonnet-5.5` (default) | 10/10 | 21/21 | 29/29 | **100%** | $0.0099 | 3.8 s |
| `anthropic/claude-haiku-5.5` | 10/10 | 21/21 | 29/29 | **100%** | **$0.0015** | 5.9 s |
| `google/gemini-3.7-flash` (fallback) | 10/10 | 21/21 | 29/29 | **100%** | $0.0040 | 7.0 s |

- **A small, easy set.** Stamps and bars print most of what is scored, so this shows the schemas and prompts work, not where they break. Worn, partial or foreign-script stamps would be the harder next set.
- **The classify prompt now lists eight kinds.** A classify-only re-run of the 26 earlier photos still sorted all 26 correctly; in particular the Silver Eagle stays a coin, per the rule that anything with a face value is a coin.
- **Graded cards and vehicles have no photo evals.** No public-domain or CC0 photo of a PSA slab or a VIN plate could be found, and a private photo of someone's VIN is not one to publish. Their lookups (PSA's record, NHTSA's decode) give the facts; what the model must do is read one number off a label, which a person checks before saving.

## What the errors look like

- **Haiku leaves card fields empty rather than guessing.** All six misses are nulls on vintage cards: set on Eddie Collins, set and brand on Rube Waddell, set, brand and year on Kid Elberfeld. None is a wrong value, and the confirm screen shows empty fields for a person to fill. Its names were right but formal: `John Franklin Baker`, `George Edward "Rube" Waddell`.
- **Every model followed the "null when you can't tell" rule** on the hard cases: no year for the reverse-only Silver Eagle, no invented mint mark on the obverse-only quarter and half dollar, and the Silver Eagle's `W` read correctly.
- **Sonnet and Gemini agreed on every scored field.** They differed only in style: Sonnet wrote `Frank "Home Run" Baker` and `Norman "Kid" Elberfeld`, Gemini `Frank Baker` and `Kid Elberfeld`.

## Limits

- 36 photos is a smoke test, not a benchmark: one card set (T206), US coins only, a handful each of comics, books, stamps and bullion, and museum-quality images rather than phone photos taken at a kitchen table.
- Three of the photos were used while the prompts were written, so they are not held out.
- The labels are mine, and grade, the field collectors argue about most, is not scored.
- Latency is from one laptop on one evening, through the Gateway; treat the differences as rough.

## Recommendation

Keep Sonnet 5.5 as the default extractor: it was right on every field at under a cent an item, and the Gemini fallback matched it, so a provider outage doesn't cost accuracy. If the AI budget were halved, route by what classify returns: Haiku for coins, which it read perfectly here at a seventh of the cost, and Sonnet for cards. On this set that cuts the mean cost per item from $0.0096 to $0.0043 with no measured loss. The next eval to build is 30 or more phone photos of real coins and modern cards, including slabs, before trusting any of these numbers in production.
