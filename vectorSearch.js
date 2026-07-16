import fs from "fs";

let database = [];

try {
  database = JSON.parse(fs.readFileSync("./vectors.json", "utf-8"));
  if (!Array.isArray(database) || database.length === 0) {
    console.warn("⚠️  vectors.json is empty. Run your embed script first.");
  }
} catch (err) {
  console.error("❌ Could not load vectors.json. Did you run embed.js first?");
  process.exit(1);
}

function cosineSimilarity(a, b) {
  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }

  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

async function search(queryEmbedding, limit = 5, minScore = 0.3) {
  const results = database.map((item) => ({
    ...item,
    score: cosineSimilarity(queryEmbedding, item.embedding)
  }));

  return results
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export default search;