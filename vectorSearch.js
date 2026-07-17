import fs from "fs";
import ollama from "ollama";
import { VECTORS_FILE, EMBED_MODEL } from "./config.js";

function magnitude(vec) {
    let sum = 0;
    for (let i = 0; i < vec.length; i++) sum += vec[i] * vec[i];
    return Math.sqrt(sum);
}

function cosineSimilarity(a, b, normA, normB) {
    if (normA === 0 || normB === 0) return 0; // avoid NaN from a zero vector

    let dot = 0;
    for (let i = 0; i < a.length; i++) dot += a[i] * b[i];

    return dot / (normA * normB);
}

function loadDatabase() {
    if (!fs.existsSync(VECTORS_FILE)) {
        console.error(`Could not find ${VECTORS_FILE}. Did you run embed.js first?`);
        return [];
    }

    try {
        const parsed = JSON.parse(fs.readFileSync(VECTORS_FILE, "utf8"));

        if (!Array.isArray(parsed) || parsed.length === 0) {
            console.warn(`${VECTORS_FILE} is empty. Run embed.js first.`);
            return [];
        }

        // Precompute each stored embedding's magnitude once here, instead of
        // recalculating it on every single search() call.
        return parsed.map(item => ({
            ...item,
            _norm: magnitude(item.embedding)
        }));
    } catch {
        console.error(`Could not parse ${VECTORS_FILE}. Did you run embed.js first?`);
        return [];
    }
}

let database = loadDatabase();

// Call if vectors.json has been regenerated since this module was loaded
// (e.g. embed.js ran again in a long-lived process).
export function reloadDatabase() {
    database = loadDatabase();
    return database.length;
}

// Embeds query text with the SAME model embed.js used — required for the
// cosine similarity scores to mean anything.
export async function embedQuery(text) {
    const result = await ollama.embed({ model: EMBED_MODEL, input: text });
    return result.embeddings[0];
}

export async function search(queryEmbedding, limit = 5, minScore = 0.3) {
    if (database.length === 0) return [];

    const queryNorm = magnitude(queryEmbedding);

    const results = database.map(item => ({
        file: item.file,
        sourceFile: item.sourceFile,
        chunkIndex: item.chunkIndex,
        text: item.text,
        score: cosineSimilarity(queryEmbedding, item.embedding, queryNorm, item._norm)
    }));

    return results
        .filter(r => r.score >= minScore)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
}

// Convenience: embed the query text and search in one call
export async function searchByText(queryText, limit = 5, minScore = 0.3) {
    const queryEmbedding = await embedQuery(queryText);
    return search(queryEmbedding, limit, minScore);
}

export default search;

// Quick manual test: node vectorSearch.js "your query here"
if (process.argv[1] && process.argv[1].endsWith("vectorSearch.js")) {
    const query = process.argv.slice(2).join(" ");

    if (!query) {
        console.log('Usage: node vectorSearch.js "your query"');
    } else {
        const results = await searchByText(query);

        console.log(`Top ${results.length} result(s) for: "${query}"\n`);

        results.forEach((r, i) => {
            console.log(`${i + 1}. [${r.score.toFixed(3)}] ${r.file}`);
            console.log(`   ${r.text.slice(0, 150).replace(/\n/g, " ")}...\n`);
        });
    }
}