import fs from "fs";
import path from "path";
import ollama from "ollama";

const CHUNKS_FOLDER = "./chunks";
const OUTPUT_FILE = "./vectors.json";


async function createEmbeddings() {

    const files = fs.readdirSync(CHUNKS_FOLDER)
        .filter(file => file.endsWith(".txt"));


    const database = [];


    for (const file of files) {

        const text = fs.readFileSync(
            path.join(CHUNKS_FOLDER, file),
            "utf8"
        );


        console.log("Embedding:", file);


        const result = await ollama.embed({
            model: "nomic-embed-text",
            input: text
        });


        database.push({
            file,
            text,
            embedding: result.embeddings[0]
        });
    }


    fs.writeFileSync(
        OUTPUT_FILE,
        JSON.stringify(database)
    );


    console.log(
        `Saved ${database.length} embeddings`
    );
}


createEmbeddings();