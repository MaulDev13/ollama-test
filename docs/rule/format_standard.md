# .txt Document Format Standard

This is the format every source document should follow before it goes into
`chunk.js`. It exists so the chunker's heading/list/section detection behaves
the same way on every file, instead of guessing at whatever formatting each
document happened to arrive in.

Plain UTF-8 text. No BOM. LF or CRLF line endings are both fine (the script
normalizes CRLF automatically).

---

## 1. Paragraphs

- One blank line between paragraphs. Not two, not zero.
- No blank lines *inside* a paragraph — if there's a blank line, it's a new
  paragraph as far as the chunker is concerned.
- Don't hard-wrap lines inside a paragraph (no manually breaking a sentence
  onto a new line at ~80 chars). Let the paragraph be one long line, or wrap
  only at natural sentence boundaries. Wrapping mid-sentence with hard line
  breaks makes the chunker treat it as several tiny paragraphs.

## 2. Headings (start a new section)

Use **Markdown-style headings** for anything structural — this is the
preferred format:

```
# Top-level section
## Subsection
### Sub-subsection
```

A heading pulls in everything below it up to the next heading — that's the
whole point, so a section's content always travels together as one chunk-safe
unit.

Legacy formats are still recognized (for documents you don't want to
rewrite), but avoid them in anything new:
- `1. TITLE IN CAPS` — a numbered heading
- `A STANDALONE ALL-CAPS LINE` (≤ 80 characters) — an implicit subheading
- `Chapter 3`, `***`, `---`, `___` on their own line — narrative
  chapter/scene breaks

Don't mix a heading style with body text on the same line. A heading is
always its own paragraph (surrounded by blank lines).

## 3. Intro lines before a list

A short line ending in `:` attaches only to the single block right after it
(usually a list) — it does *not* start a new section:

```
Ingredients for the tea:

- Dried chamomile flowers
- A pinch of cinnamon
```

Keep these under ~100 characters. If it's genuinely a heading/topic change,
use a `#`/`##` heading instead of a colon line.

## 4. Lists

Use one of: `- `, `* `, `+ `, `• `, or `1. ` / `1) ` at the start of each
line. Keep all items in a list contiguous (no blank-line gaps between items,
or the chunker will treat them as separate lists). A blank line *after* the
last item ends the list.

```
- Item one
- Item two
- Item three
```

## 5. Dialogue / short standalone lines (fiction)

Short single-sentence "paragraphs" used for rhythm or emphasis (e.g. `"She
was wrong."`) are fine — just follow the normal blank-line-between-paragraphs
rule. They'll travel along with the surrounding section automatically.

## 6. What to avoid

- Don't use ALL CAPS for emphasis inside normal prose (a full short line in
  caps gets read as a heading).
- Don't end a random mid-paragraph line with `:` unless it's really
  introducing the next block.
- Don't leave stray single characters, page numbers, or OCR artifacts on
  their own line — clean those out before chunking, or they'll get parsed as
  headings/blocks.
- Don't use tables — this format has no tabular representation; convert
  tables to a labeled list instead (`Column: value`, repeated per row, or a
  bullet per row with fields separated by ` — `).

---

## Minimal template

```
# Document Title

## 1. First Section

Intro paragraph for this section.

Another paragraph, still part of the same section.

Short intro line to a list:

- List item one
- List item two

## 2. Second Section

More content here.
```