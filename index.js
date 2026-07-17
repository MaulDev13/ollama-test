import ollama from "ollama";
import readline from "readline";
import search from "./vectorSearch.js";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function askQuestion(query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

// Simple spinner to show while waiting on embedding/search/model calls
function startSpinner(label) {
  const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
  let i = 0;
  process.stdout.write(`${label} ${frames[0]}`);

  const interval = setInterval(() => {
    i = (i + 1) % frames.length;
    process.stdout.write(`\r${label} ${frames[i]}`);
  }, 80);

  return function stopSpinner(clearLine = true) {
    clearInterval(interval);
    if (clearLine) {
      // wipe the spinner line so it doesn't leave junk before the real output
      process.stdout.write(`\r${" ".repeat(label.length + 2)}\r`);
    }
  };
}

// Clean conversation history (no injected context here — that's added per-turn only)
const messages = [
  {
    role: "system",
    content: "You are a helpful assistant. Answer questions directly and concisely based on the provided context, without unnecessary caveats."
  }
];

async function ChatOnce(userInput) {
  // Track the currently-active spinner so it can be force-stopped
  // if something throws mid-stage (server down, bad model name, etc.)
  let activeStopSpinner = null;

  function spin(label) {
    activeStopSpinner = startSpinner(label);
    return activeStopSpinner;
  }

  try {
    // 1. Embed the user's question
    let stopSpinner = spin("Embedding question...");
    const questionEmbedding = await ollama.embed({
      model: "nomic-embed-text",
      input: userInput
    });
    stopSpinner();
    activeStopSpinner = null;

    // 2. Retrieve top matching chunks (with relevance threshold)
    stopSpinner = spin("Searching documents...");
    const results = await search(questionEmbedding.embeddings[0], 5, 0.3);
    stopSpinner();
    activeStopSpinner = null;

    if (results.length === 0) {
      console.log("(No relevant context found — answering from general knowledge.)\n");
    } else {
      console.log("📄 Sources used:");
      results.forEach((r, i) =>
        console.log(`  [${i + 1}] ${r.file ?? "unknown"} (score: ${r.score.toFixed(3)})`)
      );
      console.log();
    }

    const context = results.map((r) => r.text).join("\n\n") || "No relevant context found.";

    // 3. Build a temporary augmented message for THIS call only —
    //    the raw userInput (not the context-stuffed version) is what gets stored in history.
    const augmentedMessage = {
      role: "user",
      content: `Use the following information to answer.\n\nCONTEXT:\n${context}\n\nQUESTION: ${userInput}`
    };

    console.log(messages.map(m => `${m.role}: ${m.content}`).join("\n"));

    // 4. Stream the response
    stopSpinner = spin("Waiting for model...");
    const stream = await ollama.chat({
      model: "qwen3:4b",
      messages: [...messages, augmentedMessage],
      think: true,
      stream: true
    });

    let assistantReply = "";
    let inThinking = false;
    let firstChunkReceived = false;

    for await (const chunk of stream) {
      if (!firstChunkReceived) {
        // stop the "waiting for model" spinner as soon as anything arrives
        stopSpinner();
        activeStopSpinner = null;
        firstChunkReceived = true;
      }

      const thinking = chunk.message?.thinking;
      const content = chunk.message?.content;

      if (thinking && !inThinking) {
        inThinking = true;
        process.stdout.write("Thinking...");
      }

      if (thinking && inThinking) {
        process.stdout.write(thinking);
      } else if (content) {
        if (inThinking) {
          process.stdout.write("\nAssistant: ");
          inThinking = false;
        }
        process.stdout.write(content);
        assistantReply += content;
      }
    }

    // 5. Only commit to history after a full successful response.
    //    Store the CLEAN user input, not the context-stuffed version,
    //    to avoid bloating future prompts with old retrieved chunks.
    messages.push({ role: "user", content: userInput });
    messages.push({ role: "assistant", content: assistantReply });

    console.log();
  } finally {
    // Safety net: if anything threw while a spinner was still running,
    // make sure its interval gets cleared so the process can exit cleanly
    // and the terminal isn't left with a stuck spinner line.
    if (activeStopSpinner) {
      activeStopSpinner();
    }
  }
}

async function main() {
  console.log("Welcome to the Qwen3 RAG Chat! Type 'exit' to quit.\n");

  while (true) {
    const userInput = await askQuestion("You: ");

    if (userInput.trim().toLowerCase() === "exit") {
      console.log("System: Goodbye!");
      break;
    }

    if (!userInput.trim()) {
      continue;
    }

    try {
      await ChatOnce(userInput);
    } catch (err) {
      console.error("⚠️  Error during chat:", err.message);
      // Note: messages history is untouched on failure, so the
      // conversation state stays clean for the next attempt.
    }
  }

  rl.close();
}

main().catch((err) => {
  console.error("Fatal error:", err);
  rl.close();
});