// gptAssistant.js

const openai = require("./openai");
const { getConversation } = require("./conversationStore");

/**
 * Generate AI reply for this call
 */
async function generateBotReply(callSid, userText) {
  if (!userText || !userText.trim()) return null;

  // 1) Get existing conversation for this call
  const messages = getConversation(callSid);

  // 2) Add user message
  messages.push({
    role: "user",
    content: userText.trim(),
  });

  // 3) GPT call
  const completion = await openai.chat.completions.create({
    model: "gpt-4.1-mini",
    messages,
    temperature: 0.3,
    max_tokens: 200
  });

  const reply = completion.choices?.[0]?.message?.content?.trim() || "";

  if (!reply) return null;

  // 4) Add assistant reply back to conversation
  messages.push({
    role: "assistant",
    content: reply
  });

  return reply;
}

module.exports = {
  generateBotReply,
};
