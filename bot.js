// bot.js
const TelegramBot = require('node-telegram-bot-api');
const admin = require('firebase-admin');

// 1. Initialize Firebase Admin
const serviceAccount = require('./serviceAccountKey.json'); 

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// 2. Initialize Telegram Bot
// ⚠️ SECURITY WARNING: Keep your token safe.
const token = '8204073221:AAEuEMTZoeRAPBx0IjkSc-ZafHjiTMarb6g'; 
const bot = new TelegramBot(token, { polling: true });

console.log("🤖 Bot is running...");

// --- COMMAND: /start ---
// Welcome message
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  const message = `
👋 <b>Welcome to the Work Tracker Bot!</b>

I help you track project notifications directly in Telegram.

<b>Available Commands:</b>
/help - Show this list
/getid - Get the ID of this chat
/status - Check which project is linked
/setas group <code>[TeamID]</code> - Link this chat to a project
/unlink - Disconnect this chat from a project
  `;
  bot.sendMessage(chatId, message, { parse_mode: 'HTML' });
});

// --- COMMAND: /help ---
// List commands
bot.onText(/\/help/, (msg) => {
  const chatId = msg.chat.id;
  const message = `
<b>🛠️ Command List:</b>

1️⃣ <b>/getid</b>
Returns the current Chat ID. Use this if you need to manually configure settings.

2️⃣ <b>/setas group [TeamID]</b>
Links this Telegram chat to a specific project. 
<i>Example: /setas group team_12345</i>

3️⃣ <b>/status</b>
Checks if this chat is currently receiving notifications for any project.

4️⃣ <b>/unlink</b>
Removes the link between this chat and the project. Stops notifications.
  `;
  bot.sendMessage(chatId, message, { parse_mode: 'HTML' });
});

// --- COMMAND: /getid ---
// Returns the ID of the current chat/group
bot.onText(/\/getid/, (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(chatId, `🆔 <b>Chat ID:</b> <code>${chatId}</code>`, { parse_mode: 'HTML' });
});

// --- COMMAND: /status ---
// Checks what project this chat is linked to
bot.onText(/\/status/, async (msg) => {
    const chatId = msg.chat.id;
    try {
        // Search for teams containing this chat ID
        const snapshot = await db.collection('teams').where('telegramChatId', '==', chatId.toString()).get();

        if (snapshot.empty) {
            bot.sendMessage(chatId, `⚠️ This chat is <b>not linked</b> to any project.`, { parse_mode: 'HTML' });
        } else {
            snapshot.forEach(doc => {
                const data = doc.data();
                bot.sendMessage(chatId, `✅ <b>Linked!</b>\nThis chat receives updates for: <b>${data.teamName}</b>`, { parse_mode: 'HTML' });
            });
        }
    } catch (error) {
        console.error(error);
        bot.sendMessage(chatId, "❌ Error checking status.");
    }
});

// --- COMMAND: /unlink ---
// Removes the link from Firestore
bot.onText(/\/unlink/, async (msg) => {
    const chatId = msg.chat.id;
    try {
        const snapshot = await db.collection('teams').where('telegramChatId', '==', chatId.toString()).get();

        if (snapshot.empty) {
            bot.sendMessage(chatId, `⚠️ Nothing to unlink. This chat isn't connected to a project.`, { parse_mode: 'HTML' });
            return;
        }

        // Batch update to remove the ID
        const batch = db.batch();
        let teamNames = [];

        snapshot.forEach(doc => {
            teamNames.push(doc.data().teamName);
            const ref = db.collection('teams').doc(doc.id);
            // Delete the field telegramChatId
            batch.update(ref, { telegramChatId: admin.firestore.FieldValue.delete() });
        });

        await batch.commit();
        bot.sendMessage(chatId, `🔌 <b>Unlinked!</b>\nDisconnected from: ${teamNames.join(', ')}`, { parse_mode: 'HTML' });

    } catch (error) {
        console.error(error);
        bot.sendMessage(chatId, "❌ Error unlinking project.");
    }
});

// --- COMMAND: /setas group <TeamID> ---
// Links this Telegram Chat to a specific Team/Project in Firestore
bot.onText(/\/setas group (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const teamId = match[1].trim(); 

  try {
    const teamRef = db.collection('teams').doc(teamId);
    const teamDoc = await teamRef.get();

    if (!teamDoc.exists) {
      bot.sendMessage(chatId, `❌ Project with ID <code>${teamId}</code> not found.`, { parse_mode: 'HTML' });
      return;
    }

    // Update Firestore
    await teamRef.update({
      telegramChatId: chatId.toString() 
    });

    bot.sendMessage(chatId, `✅ <b>Success!</b>\nThis chat is now linked to project: <b>${teamDoc.data().teamName}</b>`, { parse_mode: 'HTML' });

  } catch (error) {
    console.error(error);
    bot.sendMessage(chatId, `❌ Error linking project: ${error.message}`);
  }
});

const http = require('http');
const server = http.createServer((req, res) => {
    res.writeHead(200);
    res.end('Telegram Bot is running!');
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
    console.log(`Server is listening on port ${PORT}`);
});