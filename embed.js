import fs from "fs";
import path from "path";
import crypto from "crypto";
import ollama from "ollama";
import { CHUNKS_FOLDER, VECTORS_FILE, EMBED_MODEL, BATCH_SIZE } from "./config.js";

function hashText(text) {
    return crypto.createHash("sha256").update(text).digest("hex");
}

function loadExistingDatabase() {
    if (!fs.existsSync(VECTORS_FILE)) return [];

    try {
        const parsed = JSON.parse(fs.readFileSync(VECTORS_FILE, "utf8"));
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        console.warn(`Could not parse existing ${VECTORS_FILE}, starting fresh.`);
        return [];
    }
}

function saveDatabase(database) {
    fs.writeFileSync(VECTORS_FILE, JSON.stringify(database));
}

// "story_chunk_3.txt" -> "story"
function sourceFileOf(chunkFileName) {
    return chunkFileName.replace(/_chunk_\d+\.txt$/, "");
}

// "story_chunk_3.txt" -> 3
function chunkIndexOf(chunkFileName) {
    const match = chunkFileName.match(/_chunk_(\d+)\.txt$/);
    return match ? Number(match[1]) : null;
}

async function embedBatch(texts) {
    const result = await ollama.embed({ model: EMBED_MODEL, input: texts });
    return result.embeddings;
}

async function createEmbeddings() {
    if (!fs.existsSync(CHUNKS_FOLDER)) {
        console.error(`Chunks folder not found: ${CHUNKS_FOLDER}. Run chunk.js first.`);
        process.exit(1);
    }

    const files = fs.readdirSync(CHUNKS_FOLDER)
        .filter(file => file.endsWith(".txt"))
        .sort();

    if (files.length === 0) {
        console.warn(`No .txt chunks found in ${CHUNKS_FOLDER}.`);
        return;
    }

    const existing = loadExistingDatabase();
    const existingByFile = new Map(existing.map(item => [item.file, item]));

    // Only (re-)embed chunks that are new or whose content actually changed.
    // A content hash (not just filename) means an edited chunk gets re-embedded
    // even though the filename is the same.
    const toEmbed = [];
    const unchanged = [];

    for (const file of files) {
        const text = fs.readFileSync(path.join(CHUNKS_FOLDER, file), "utf8");
        const hash = hashText(text);
        const prev = existingByFile.get(file);

        if (prev && prev.hash === hash) {
            unchanged.push(prev);
        } else {
            toEmbed.push({ file, text, hash });
        }
    }

    if (toEmbed.length === 0) {
        console.log(`Nothing to embed — all ${files.length} chunk(s) already up to date.`);
        return;
    }

    console.log(`Embedding ${toEmbed.length} new/changed chunk(s), skipping ${unchanged.length} unchanged.`);

    const database = [...unchanged];
    const totalBatches = Math.ceil(toEmbed.length / BATCH_SIZE);

    for (let i = 0; i < toEmbed.length; i += BATCH_SIZE) {
        const batch = toEmbed.slice(i, i + BATCH_SIZE);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;

        console.log(`Batch ${batchNum}/${totalBatches}: ${batch.map(b => b.file).join(", ")}`);

        try {
            const embeddings = await embedBatch(batch.map(b => b.text));

            batch.forEach((item, idx) => {
                database.push({
                    file: item.file,
                    sourceFile: sourceFileOf(item.file),
                    chunkIndex: chunkIndexOf(item.file),
                    text: item.text,
                    hash: item.hash,
                    embedding: embeddings[idx]
                });
            });

            // Save after every batch so a later failure doesn't lose earlier work —
            // re-running will skip everything already saved here.
            saveDatabase(database);
        } catch (err) {
            console.error(`Failed on batch ${batchNum} (starting at "${batch[0].file}"): ${err.message}`);
            console.error("Progress so far was saved. Fix the issue and re-run — completed chunks will be skipped.");
            process.exit(1);
        }
    }

    // Drop entries for chunk files that no longer exist on disk (e.g. deleted/renamed)
    const currentFiles = new Set(files);
    const finalDatabase = database.filter(item => currentFiles.has(item.file));

    saveDatabase(finalDatabase);

    console.log(`Saved ${finalDatabase.length} embeddings to ${VECTORS_FILE}`);
}

createEmbeddings().catch(err => {
    console.error("Unexpected error:", err.message);
    if (err.message?.includes("ECONNREFUSED")) {
        console.error("Is Ollama running? Try: ollama serve");
    }
    process.exit(1);
});