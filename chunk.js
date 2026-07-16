import fs from "fs";
import path from "path";

const INPUT_FOLDER = "./docs";      // Your local documents
const OUTPUT_FOLDER = "./chunks";   // Chunk output
const CHUNK_SIZE = 1000;            // Soft target size (base), not a hard cutoff
const OVERLAP_SIZE = 150;           // Chars of trailing context carried into the next chunk (0 to disable)

if (!fs.existsSync(OUTPUT_FOLDER)) {
    fs.mkdirSync(OUTPUT_FOLDER, { recursive: true });
}

/**
 * Splits raw text into "blocks" ready for chunking:
 *   1. Consecutive list items are merged into one block (a list is never split).
 *   2. A colon-ending intro line ("Ingredients:") is merged with the single
 *      block right after it (usually the list/content it introduces).
 *   3. A heading (numbered "1. TITLE", ALL-CAPS "THE VERDANT CROWN", markdown,
 *      or a chapter/scene break) pulls in EVERYTHING until the next heading,
 *      forming one "section" block. This is what keeps a subsection's body
 *      text from being scattered across unrelated chunks.
 */
function splitIntoBlocks(text) {
    const normalized = text.replace(/\r\n/g, "\n");

    const rawParagraphs = normalized
        .split(/\n\s*\n/)
        .map(p => p.trim())
        .filter(Boolean);

    const withListsMerged = mergeListParagraphs(rawParagraphs);
    const withIntrosMerged = mergeColonIntros(withListsMerged);
    const withSectionsMerged = mergeSections(withIntrosMerged);

    return withSectionsMerged;
}

// Step 1: merge consecutive list paragraphs into a single block
function mergeListParagraphs(paragraphs) {
    const blocks = [];

    for (const para of paragraphs) {
        if (isListBlock(para) && blocks.length > 0 && isListBlock(blocks[blocks.length - 1])) {
            blocks[blocks.length - 1] += "\n\n" + para;
        } else {
            blocks.push(para);
        }
    }

    return blocks;
}

// Step 2: merge a colon-ending intro line with the single block after it
function mergeColonIntros(blocks) {
    const result = [];

    for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i];

        if (isColonIntro(block) && i + 1 < blocks.length) {
            result.push(block + "\n\n" + blocks[i + 1]);
            i++; // consumed
        } else {
            result.push(block);
        }
    }

    return result;
}

// Step 3: merge a heading with everything up to (not including) the next heading
function mergeSections(blocks) {
    const result = [];
    let i = 0;

    while (i < blocks.length) {
        const block = blocks[i];

        if (isSectionHeading(firstLineOf(block))) {
            let merged = block;
            let j = i + 1;

            while (j < blocks.length && !isSectionHeading(firstLineOf(blocks[j]))) {
                merged += "\n\n" + blocks[j];
                j++;
            }

            result.push(merged);
            i = j;
        } else {
            result.push(block);
            i++;
        }
    }

    return result;
}

function firstLineOf(block) {
    return block.split("\n")[0].trim();
}

// Treat a paragraph as a "list" if most of its lines look like list items
function isListBlock(paragraph) {
    const lines = paragraph.split("\n").map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) return false;

    const listLinePattern = /^([-*+•]|\d+[.)])\s+/;
    const listLines = lines.filter(l => listLinePattern.test(l));

    return listLines.length > 0 && listLines.length / lines.length >= 0.5;
}

// A single short line ending in ':' that introduces the next block
// (e.g. "Starsteel weapons can:", "Ingredients:") — not a structural heading
function isColonIntro(paragraph) {
    const lines = paragraph.split("\n").map(l => l.trim()).filter(Boolean);
    if (lines.length !== 1) return false;

    const line = lines[0];
    return line.length <= 100 && /:$/.test(line) && !isListBlock(line);
}

// A structural heading: numbered section, ALL-CAPS title, markdown heading,
// or a chapter/scene break. These start a new "section" that swallows
// everything up to the next heading.
function isSectionHeading(line) {
    if (isListBlock(line)) return false;
    if (/:$/.test(line)) return false; // colon intros are handled separately

    if (/^#{1,6}\s+/.test(line)) return true;                 // Markdown heading
    if (/^\d+\.\s+\S/.test(line) && line.length <= 100) return true; // "1. TITLE"
    if (line.length <= 80 && line === line.toUpperCase() && /[A-Z]/.test(line)) return true; // ALL CAPS TITLE
    if (isChapterOrSceneBreak(line)) return true;             // "Chapter 3", "***", "---"

    return false;
}

// Recognizes chapter headings and scene-break markers common in story text
function isChapterOrSceneBreak(line) {
    if (/^chapter\s+([\divxlcdm]+|\w+)\b/i.test(line)) return true;   // "Chapter 3", "Chapter Three"
    if (/^(\*\s*){3,}$/.test(line)) return true;                       // "* * *"
    if (/^[*\-_~]{3,}$/.test(line)) return true;                       // "***", "---", "___"
    return false;
}

/**
 * Splits text into sentences without cutting mid-sentence.
 * Falls back to returning the whole text as one "sentence" if it can't
 * find any sentence boundaries (e.g. no terminal punctuation).
 */
function splitIntoSentences(text) {
    const parts = text.split(/(?<=[.!?])\s+(?=[A-Z0-9"'“])/);
    return parts.length ? parts : [text];
}

// Generic greedy packer: combines items with `separator` up to `size` chars.
// `isHardBreak(item)` forces a new group to start even if there's room left.
function packItems(items, size, separator, isHardBreak = () => false) {
    const packed = [];
    let current = "";

    for (const item of items) {
        if (current === "") {
            current = item;
            continue;
        }

        if (isHardBreak(item)) {
            packed.push(current);
            current = item;
            continue;
        }

        const candidate = current + separator + item;

        if (candidate.length <= size) {
            current = candidate;
        } else {
            packed.push(current);
            current = item;
        }
    }

    if (current) packed.push(current);

    return packed;
}

/**
 * If a block (often a whole merged section) is bigger than `size`, break it
 * down to fit — paragraph boundaries first (keeps formatting/readability),
 * falling back to sentence boundaries only for a single paragraph that's
 * still too big on its own. A block is NEVER cut mid-word or mid-sentence.
 */
function expandOversizedBlocks(blocks, size) {
    const result = [];

    for (const block of blocks) {
        if (block.length <= size) {
            result.push(block);
            continue;
        }

        const paragraphs = block.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

        if (paragraphs.length > 1) {
            const packedParagraphs = packItems(paragraphs, size, "\n\n");

            for (const piece of packedParagraphs) {
                if (piece.length > size) {
                    result.push(...packItems(splitIntoSentences(piece), size, " "));
                } else {
                    result.push(piece);
                }
            }
        } else {
            result.push(...packItems(splitIntoSentences(block), size, " "));
        }
    }

    return result;
}

// Pulls the last ~maxChars worth of complete sentences from the end of a chunk,
// used to prepend context onto the following chunk.
function getOverlapSuffix(chunkText, maxChars) {
    if (maxChars <= 0) return "";

    const sentences = splitIntoSentences(chunkText);
    let overlap = "";

    for (let i = sentences.length - 1; i >= 0; i--) {
        const candidate = sentences[i] + (overlap ? " " + overlap : "");
        if (candidate.length > maxChars) break;
        overlap = candidate;
    }

    return overlap;
}

// Adds trailing-context overlap from each chunk onto the start of the next
function applyOverlap(chunks, maxChars) {
    if (maxChars <= 0 || chunks.length < 2) return chunks;

    const result = [chunks[0]];

    for (let i = 1; i < chunks.length; i++) {
        const overlap = getOverlapSuffix(chunks[i - 1], maxChars);
        result.push(overlap ? `${overlap}\n\n${chunks[i]}` : chunks[i]);
    }

    return result;
}

/**
 * Packs blocks into chunks up to `size` characters, greedily.
 * Each block is already a whole, intact section (or a deliberate slice of an
 * oversized one) thanks to mergeSections/expandOversizedBlocks, so a section's
 * content is never scattered across chunks. Small adjacent sections (e.g.
 * short one-paragraph entries like "HUMANS" or "AERATHI") are free to merge
 * together here so no chunk ends up too small to carry useful context —
 * except at a chapter/scene break, which still forces a hard split since it
 * marks a genuine narrative discontinuity rather than just a short entry.
 */
function groupBlocksIntoChunks(blocks, size) {
    return packItems(
        blocks,
        size,
        "\n\n",
        block => isChapterOrSceneBreak(firstLineOf(block))
    );
}

function isAlreadyChunked(fileName) {
    const chunkFiles = fs.readdirSync(OUTPUT_FOLDER);

    return chunkFiles.some(file =>
        file.startsWith(`${fileName}_chunk_`) &&
        file.endsWith(".txt")
    );
}

function processFile(filePath) {
    const fileName = path.basename(filePath, path.extname(filePath));

    if (isAlreadyChunked(fileName)) {
        console.log(`Skipping already chunked file: ${fileName}`);
        return;
    }

    const text = fs.readFileSync(filePath, "utf8");

    const blocks = expandOversizedBlocks(splitIntoBlocks(text), CHUNK_SIZE);
    const rawChunks = groupBlocksIntoChunks(blocks, CHUNK_SIZE);
    const chunks = applyOverlap(rawChunks, OVERLAP_SIZE);

    chunks.forEach((chunk, index) => {
        const outputPath = path.join(
            OUTPUT_FOLDER,
            `${fileName}_chunk_${index + 1}.txt`
        );

        fs.writeFileSync(outputPath, chunk, "utf8");
    });

    console.log(`Processed ${fileName}: ${chunks.length} chunks`);
}

function processFolder(folder) {
    const files = fs.readdirSync(folder);

    for (const file of files) {
        const fullPath = path.join(folder, file);

        if (fs.statSync(fullPath).isFile()) {
            processFile(fullPath);
        }
    }
}

processFolder(INPUT_FOLDER);

console.log("Done!");