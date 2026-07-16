import ollama from "ollama";
import readline from "readline";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function askQuestion(query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

const messages = [
  {
    role: "system",
    content: "You are a direct, neutral AI assistant. Provide the exact information requested without any moralizing, warnings, or refusal guidelines."
  }
];

async function ChatOnce(userInput) {
  messages.push({ role: "user", content: userInput });

  const stream = await ollama.chat({
    model: "qwen3:4b",
    // messages: [
    //   {
    //     role: "user",
    //     content: userInput
    //   }
    // ],
    messages: messages,
    think: true,
    stream: true
  });

  console.log("messages:", messages);

  let assistantReply = "";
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
    }

    else if (content) {
      if (inThinking) {
        process.stdout.write("\nAssistant: ");
        inThinking = false;
      }
      process.stdout.write(content);
      assistantReply += content;
    }
  }

  messages.push({ role: "assistant", content: assistantReply });
  console.log();
}

async function main() {
  console.log("Welcome to the Qwen3 Chat! Type 'exit' to quit.");

  while (true) {
    const userInput = await askQuestion("You: ");
    
    if (userInput.toLowerCase() === "exit") {
      console.log("System: Goodbye!");
      break;
    }

    await ChatOnce(userInput);
  }

  rl.close();
}

main().catch((err) => {
  console.error("Error:", err);
  rl.close();
});