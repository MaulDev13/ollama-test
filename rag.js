import fs from "fs";
import path from "path";

const CHUNKS_FOLDER = "./chunks";

function loadChunks() {
    const files = fs.readdirSync(CHUNKS_FOLDER);

    return files
        .filter(file => file.endsWith(".txt"))
        .map(file => {
            return {
                file,
                text: fs.readFileSync(
                    path.join(CHUNKS_FOLDER, file),
                    "utf8"
                )
            };
        });
}


function searchChunks(query, chunks, limit = 3) {
    const words = query
        .toLowerCase()
        .split(/\s+/);

    const scored = chunks.map(chunk => {

        let score = 0;
        const content = chunk.text.toLowerCase();

        for (const word of words) {
            if (content.includes(word)) {
                score++;
            }
        }

        return {
            ...chunk,
            score
        };
    });

    return scored
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
}


export {
    loadChunks,
    searchChunks
};