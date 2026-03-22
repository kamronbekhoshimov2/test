// ================= TELEGRAM BOT KONFIGURATSIYASI =================
// Bu qiymatlarni o'zingiznikiga moslang.
const TELEGRAM_BOT_TOKEN = "6873607926:AAFEFpW-NsXbcU8zjmxIN_2dgRk-_K03_YM";
const TELEGRAM_ADMIN_CHAT_IDS = ["656241681"]; // admin doimo oladi
const TELEGRAM_USERS_FILE = "data/users.json"; // [{name, group, chatId}]
const TELEGRAM_CHAT_FALLBACK_FILE = "data/chat-ids.json"; // qo'shimcha umumiy ID lar

const normalize = (str) => (str || "").toLowerCase().trim();

async function readUsers() {
  try {
    const res = await fetch(TELEGRAM_USERS_FILE, { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const users = await res.json();
    if (Array.isArray(users)) return users;
  } catch (err) {
    console.warn("users.json o'qishda muammo:", err);
  }
  return [];
}

async function readFallbackChatIds() {
  try {
    const res = await fetch(TELEGRAM_CHAT_FALLBACK_FILE, {
      cache: "no-cache",
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const ids = await res.json();
    if (Array.isArray(ids) && ids.length > 0) {
      return ids.map((id) => String(id).trim()).filter(Boolean);
    }
  } catch (err) {
    console.warn("chat-ids.json o'qishda muammo:", err);
  }
  return [];
}

async function resolveRecipients(userData) {
  const users = await readUsers();
  const fullNameKey = normalize(
    `${userData.firstName || ""} ${userData.lastName || ""}`,
  );
  const groupKey = normalize(userData.group || "");

  const matched = users
    .filter((u) => {
      const nameOk = normalize(u.name) === fullNameKey;
      const groupOk = !u.group || normalize(u.group) === groupKey;
      return nameOk && groupOk;
    })
    .map((u) => String(u.chatId));

  const fallback = await readFallbackChatIds();

  // Admin har doim qo'shiladi; dublikatlarni yo'qotamiz.
  const recipients = Array.from(
    new Set([...matched, ...fallback, ...TELEGRAM_ADMIN_CHAT_IDS]),
  ).filter(Boolean);

  return recipients;
}

// ================= Telegramga yuborish funksiyasi =================
async function sendResultToTelegram(userData, testResult) {
  const { firstName, lastName, group } = userData;
  const { topic, score, total, timeTaken, wrongAnswers } = testResult;

  const pct = Math.round((score / total) * 100);
  const grade =
    pct >= 90
      ? "A (Ajoyib) ⭐️⭐️⭐️"
      : pct >= 75
        ? "B (Yaxshi) ⭐️⭐️"
        : pct >= 55
          ? "C (Qoniqarli) ⭐️"
          : "F (Qoniqarsiz) ❌";

  const wrongList =
    wrongAnswers.length === 0
      ? "✅ Hammasi to'g'ri!"
      : wrongAnswers
          .map(
            (w, i) =>
              `${i + 1}. ✗ ${w.question}\n    ✓ To'g'ri javob: ${w.correct}`,
          )
          .join("\n");

  const msg = `
🎯 *FRONTEND TEST NATIJASI*
──────────────────────────

🧑‍🎓 *Ism:* ${firstName} ${lastName}
🏷️ *Guruh:* ${group}
📚 *Bo'lim:* ${topic}

──────────────────────────
📈 *Ball:* ${score}/${total}
🔢 *Foiz:* ${pct}%
🏆 *Baho:* ${grade}
⏱️ *Vaqt:* ${timeTaken}
──────────────────────────
❗️ *Noto'g'ri javoblar:*
${wrongList}
──────────────────────────
🕒 ${new Date().toLocaleString("uz-UZ")}
`.trim();

  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;

  try {
    const chatIds = await resolveRecipients(userData);
    if (!chatIds || chatIds.length === 0) {
      console.error("Telegram chat ID topilmadi.");
      return false;
    }

    const results = await Promise.all(
      chatIds.map(async (chatId) => {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: msg,
            parse_mode: "Markdown",
          }),
        });
        const data = await res.json();
        if (!data.ok) {
          console.error(`Telegram xatosi (${chatId}):`, data.description);
        }
        return data.ok;
      }),
    );
    return results.every(Boolean);
  } catch (err) {
    console.error("Telegram xatosi:", err);
    return false;
  }
}
