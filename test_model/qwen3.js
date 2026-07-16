import ollama from "ollama";

async function main() {
  const stream = await ollama.chat({
    model: "qwen3:4b",
    messages: [
      {
        role: "user",
        content: "what is 1+1?"
      }
    ],
    think: true,
    stream: true
  });

  let inThinking = false;

  for await (const chunk of stream) {
    const thinking = chunk.message?.thinking;
    const content = chunk.message?.content;

    if (thinking && !inThinking) {
      inThinking = true;
      process.stdout.write("Thinking...");
    }

    if (thinking && inThinking) {
      process.stdout.write(thinking);
    } else if (content) {
      process.stdout.write(content);
    }
  }

  console.log();
}

main().catch((err) => {
  console.error("Error:", err);
});