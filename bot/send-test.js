/**
 * Send a quick test message to all chat IDs in data/chat-ids.json
 * Usage: node bot/send-test.js "Hello!"
 */
const fs = require("fs");
const path = require("path");

const TOKEN =
  process.env.TELEGRAM_BOT_TOKEN ||
  "8139948146:AAE4dlFU019RS2PJskOXgE4o3RNNw8vkAoU";
const API = `https://api.telegram.org/bot${TOKEN}`;
const DATA_FILE = path.join(__dirname, "..", "data", "chat-ids.json");

const text = process.argv[2] || "Test xabar: front-end quiz yuborishi tekshiruv";

function getChatIds() {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) return arr.map(String);
  } catch (e) {
    console.error("chat-ids.json o'qishda xato:", e);
  }
  return [];
}

async function send(chatId) {
  const res = await fetch(`${API}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  const data = await res.json();
  if (!data.ok) {
    console.error(`⚠️ ${chatId}: ${data.description}`);
  } else {
    console.log(`✅ ${chatId} ga yuborildi`);
  }
}

async function main() {
  const ids = getChatIds();
  if (!ids.length) {
    console.log("chat-ids.json bo'sh");
    return;
  }
  for (const id of ids) {
    await send(id);
  }
}

main();
