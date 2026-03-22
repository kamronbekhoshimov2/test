/**
 * Telegram bot poller:
 * - /start: so'raydi "Ism Familiya Guruh" va chat_id ni saqlaydi.
 * - Keyingi matnni (ism familiya guruh) users.json ga yozadi.
 * - chat-ids.json dagi umumiy ID larni ham saqlab boradi (admin va hokazo).
 *
 * Run: node bot/telegram-bot.js   (Node 18+)
 */

const fs = require("fs");
const path = require("path");

const TOKEN =
  process.env.TELEGRAM_BOT_TOKEN ||
  "8139948146:AAE4dlFU019RS2PJskOXgE4o3RNNw8vkAoU";
const API = `https://api.telegram.org/bot${TOKEN}`;

const CHAT_FILE = path.join(__dirname, "..", "data", "chat-ids.json");
const USERS_FILE = path.join(__dirname, "..", "data", "users.json");

const pendingProfile = new Set(); // chat_id lar
let offset = 0;

const normalize = (s) => (s || "").toLowerCase().trim();

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return fallback;
  }
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function ensureChatId(chatId) {
  const list = readJson(CHAT_FILE, []);
  const str = String(chatId);
  if (!list.includes(str)) {
    list.push(str);
    writeJson(CHAT_FILE, list);
    console.log("Saved chat_id:", str);
  }
}

function saveUser(chatId, text) {
  const parts = text.trim().split(/\s+/);
  if (parts.length < 3) {
    return { ok: false, reason: "format" };
  }
  const fullName = `${parts[0]} ${parts[1]}`;
  const group = parts.slice(2).join(" ");
  const users = readJson(USERS_FILE, []);
  const nameKey = normalize(fullName);
  const groupKey = normalize(group);

  // update existing by chatId or same name+group
  const idx = users.findIndex(
    (u) =>
      String(u.chatId) === String(chatId) ||
      (normalize(u.name) === nameKey && normalize(u.group || "") === groupKey),
  );
  const record = { chatId: String(chatId), name: fullName, group };
  if (idx >= 0) users[idx] = record;
  else users.push(record);

  writeJson(USERS_FILE, users);
  ensureChatId(chatId); // ham chat-ids.json ga qo'shib boramiz

  console.log("Saved user:", record);
  return { ok: true, record };
}

async function sendMessage(chatId, text) {
  await fetch(`${API}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
}

async function handleUpdate(update) {
  const msg = update.message;
  if (!msg || !msg.chat || !msg.chat.id) return;
  const chatId = msg.chat.id;
  const text = (msg.text || "").trim();

  if (text.startsWith("/start")) {
    pendingProfile.add(chatId);
    await sendMessage(
      chatId,
      "Salom! Ism Familiya va guruhni yuboring (misol: Ali Valiyev 102-21). Shunda natijalar aynan sizga ham keladi.",
    );
    return;
  }

  if (text.startsWith("/name")) {
    pendingProfile.add(chatId);
    await sendMessage(
      chatId,
      "Ism Familiya va guruhni yuboring (misol: Ali Valiyev 102-21).",
    );
    return;
  }

  if (pendingProfile.has(chatId)) {
    const res = saveUser(chatId, text);
    if (res.ok) {
      pendingProfile.delete(chatId);
      await sendMessage(
        chatId,
        `Rahmat, ${res.record.name} (${res.record.group}) saqlandi. Endi test tugagach natija shu botdan keladi.`,
      );
    } else {
      await sendMessage(
        chatId,
        "Format xato. Iltimos: Ism Familiya Guruh (misol: Ali Valiyev 102-21)",
      );
    }
    return;
  }
}

async function poll() {
  try {
    const res = await fetch(`${API}/getUpdates?timeout=50&offset=${offset}`);
    const data = await res.json();
    if (data.ok && Array.isArray(data.result)) {
      for (const upd of data.result) {
        offset = upd.update_id + 1;
        await handleUpdate(upd);
      }
    } else {
      console.error("getUpdates error:", data);
    }
  } catch (err) {
    console.error("Polling error:", err);
  } finally {
    setImmediate(poll);
  }
}

console.log("Telegram bot poller started...");
poll();
