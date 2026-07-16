# Normalization Prompt

Paste this into an LLM (Claude, etc.) along with a raw document, to convert
it into the standard `.txt` format before running `chunk.js`. Works for
messy PDFs-turned-text, Word exports, scraped web pages, notes, stories,
reference docs — whatever the source.

---

## The prompt

```
You are reformatting a document into a strict plain-text standard so it can
be reliably split into chunks later. Do not summarize, shorten, rephrase, or
change any wording — only adjust structure and formatting. Preserve every
sentence and every fact exactly as written.

Apply these rules:

1. PARAGRAPHS: exactly one blank line between paragraphs. No blank lines
   inside a paragraph. Do not hard-wrap lines mid-sentence — let each
   paragraph run as continuous text (or wrap only at sentence ends).

2. HEADINGS: convert any titles, section names, or chapter markers into
   Markdown headings using # for top-level sections and ## for
   subsections (### for a third level if needed). Each heading must be on
   its own line, surrounded by blank lines. If the source has numbered
   sections (e.g. "1. Introduction"), keep the number but still use a #
   heading: "# 1. Introduction".

3. SCENE/CHAPTER BREAKS (fiction only): if the source marks a scene break
   with something like a blank line, "***", or similar, represent it as a
   standalone line of exactly "---" surrounded by blank lines.

4. LIST INTROS: a short line that introduces a list (e.g. "Ingredients:")
   should end with a colon, be on its own line, and be immediately followed
   by the list with no blank line-gaps between list items.

5. LISTS: format every list item as "- " followed by the item text, one per
   line, no blank lines between items.

6. CLEANUP: remove page numbers, running headers/footers, OCR garbage
   characters, and any other non-content artifacts. Remove duplicate
   whitespace. Do not remove or alter any actual sentence content.

7. TABLES: convert any table into a list, one bullet per row, formatting
   each row as "Field: value — Field: value — ...".

8. Do not add commentary, notes, or a summary. Output ONLY the reformatted
   document — no preamble, no explanation, no code fences around the whole
   output.

Here is the document to reformat:

[PASTE DOCUMENT HERE]
```

---

## Notes

- If you're normalizing many files, run this once per file with fresh
  context each time (don't batch multiple documents into one prompt) —
  that keeps output length manageable and avoids the model summarizing
  under pressure.
- For very long documents, the model may need to work in sections. If a
  document is too big for one pass, split it at natural section breaks
  first, normalize each part, then concatenate.
- After normalizing, spot-check against `FORMAT_STANDARD.md` — in
  particular, that no paragraph got hard-wrapped, and that section headings
  actually landed on `#`/`##` lines rather than being left as plain text.