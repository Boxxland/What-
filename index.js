const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  Partials
} = require("discord.js");

const express = require("express");
const fs = require("fs");

const TOKEN = process.env.TOKEN;

if (!TOKEN) {
  console.log("❌ TOKEN MISSING");
  process.exit(1);
}

// ===== WEB =====
const app = express();

app.get("/", (req, res) => {
  res.send("🤖 Bot Online");
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("🌐 Web running on port " + PORT);
});

// ===== DATA =====
let data = {
  money: {},
  inventory: {},
  shop: []
};

if (fs.existsSync("data.json")) {
  try {
    data = JSON.parse(fs.readFileSync("data.json"));
  } catch {
    console.log("❌ data.json error");
  }
}

function saveData() {
  fs.writeFileSync(
    "data.json",
    JSON.stringify(data, null, 2)
  );
}

// ===== LOGIN =====
const session = {};
const otpStore = {};

// ===== CLIENT =====
const client = new Client({
  intents: [GatewayIntentBits.Guilds],
  partials: [Partials.Channel]
});

// ===== COMMANDS =====
const commands = [

  new SlashCommandBuilder()
    .setName("login")
    .setDescription("ส่ง OTP"),

  new SlashCommandBuilder()
    .setName("verify")
    .setDescription("ยืนยัน OTP")
    .addIntegerOption(o =>
      o
        .setName("otp")
        .setDescription("รหัส OTP")
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("balance")
    .setDescription("ดูเงิน"),

  new SlashCommandBuilder()
    .setName("inventory")
    .setDescription("ดูของ"),

  new SlashCommandBuilder()
    .setName("shop")
    .setDescription("ดูร้านค้า"),

  new SlashCommandBuilder()
    .setName("sell")
    .setDescription("ขายของ"),

  new SlashCommandBuilder()
    .setName("buy")
    .setDescription("ซื้อของ")
    .addIntegerOption(o =>
      o
        .setName("id")
        .setDescription("ไอดีสินค้า")
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("leaderboard")
    .setDescription("อันดับเงิน")

].map(c => c.toJSON());

// ===== READY =====
client.once("ready", async () => {

  console.log("✅ Logged in as " + client.user.tag);

  try {

    const rest = new REST({ version: "10" })
      .setToken(TOKEN);

    await rest.put(
      Routes.applicationCommands(client.application.id),
      { body: commands }
    );

    console.log("✅ Slash commands ready");

  } catch (err) {
    console.error(err);
  }

});

// ===== INTERACTION =====
client.on("interactionCreate", async (i) => {

  if (!i.isChatInputCommand()) return;

  const id = i.user.id;

  if (!data.money[id]) data.money[id] = 100;
  if (!data.inventory[id]) data.inventory[id] = [];

  // ===== LOGIN =====
  if (i.commandName === "login") {

    const otp =
      Math.floor(100000 + Math.random() * 900000);

    otpStore[id] = {
      code: otp,
      expire: Date.now() + 60000
    };

    try {

      await i.user.send(
        "🔐 OTP: " + otp
      );

      return i.reply({
        content: "📩 ส่ง OTP แล้ว",
        ephemeral: true
      });

    } catch {

      return i.reply({
        content: "❌ เปิด DM ก่อน",
        ephemeral: true
      });

    }

  }

  // ===== VERIFY =====
  if (i.commandName === "verify") {

    const input =
      i.options.getInteger("otp");

    const otp = otpStore[id];

    if (
      !otp ||
      Date.now() > otp.expire ||
      input !== otp.code
    ) {

      return i.reply({
        content: "❌ OTP ไม่ถูก",
        ephemeral: true
      });

    }

    session[id] = true;

    delete otpStore[id];

    return i.reply({
      content: "🔓 เข้าสู่ระบบแล้ว",
      ephemeral: true
    });

  }

  // ===== CHECK LOGIN =====
  if (!session[id]) {

    return i.reply({
      content: "❌ ต้อง login ก่อน",
      ephemeral: true
    });

  }

  // ===== BALANCE =====
  if (i.commandName === "balance") {

    return i.reply(
      "💰 เงิน: " + data.money[id]
    );

  }

  // ===== INVENTORY =====
  if (i.commandName === "inventory") {

    const inv = data.inventory[id];

    if (!inv.length) {
      return i.reply("🎒 ไม่มีของ");
    }

    let text = "🎒 ของของคุณ:\n";

    inv.forEach((x, idx) => {
      text +=
        `${idx + 1}. ${x.name} | ${x.price}\n`;
    });

    return i.reply(text);

  }

  // ===== SELL =====
  if (i.commandName === "sell") {

    const item = {
      id: Date.now(),
      name: "Item",
      price: 100,
      seller: id
    };

    data.shop.push(item);

    saveData();

    return i.reply(
      "🛒 ลงขายแล้ว ID: " + item.id
    );

  }

  // ===== SHOP =====
  if (i.commandName === "shop") {

    if (!data.shop.length) {
      return i.reply("🏪 ไม่มีของ");
    }

    let text = "🏪 ร้านค้า:\n";

    data.shop.forEach(x => {

      text +=
        `ID:${x.id} | ${x.name} | ${x.price}\n`;

    });

    return i.reply(text);

  }

  // ===== BUY =====
  if (i.commandName === "buy") {

    const itemId =
      i.options.getInteger("id");

    const item =
      data.shop.find(x => x.id === itemId);

    if (!item) {
      return i.reply("❌ ไม่พบสินค้า");
    }

    if (data.money[id] < item.price) {
      return i.reply("❌ เงินไม่พอ");
    }

    data.money[id] -= item.price;

    data.inventory[id].push(item);

    data.shop =
      data.shop.filter(x => x.id !== itemId);

    saveData();

    return i.reply("✅ ซื้อสำเร็จ");

  }

  // ===== LEADERBOARD =====
  if (i.commandName === "leaderboard") {

    const top =
      Object.entries(data.money)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);

    let text = "🏆 Leaderboard:\n";

    top.forEach((u, idx) => {

      text +=
        `${idx + 1}. ${u[0]} - ${u[1]}\n`;

    });

    return i.reply(text);

  }

});

// ===== LOGIN =====
client.login(TOKEN).catch(console.error);
