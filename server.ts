import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { Client, GatewayIntentBits, Partials, REST, Routes, SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import * as sqlite3 from 'sqlite3';
import { open } from 'sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Database setup
let db: any;
async function setupDB() {
  db = await open({
    filename: path.join(__dirname, 'database.sqlite'),
    driver: sqlite3.Database
  });
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      points INTEGER DEFAULT 0,
      message_count INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS config (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);
}

// Discord Bot Setup
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

const commands = [
  new SlashCommandBuilder()
    .setName('points')
    .setDescription('عرض نقاطك أو نقاط شخص آخر')
    .addUserOption(option => 
      option.setName('user')
        .setDescription('الشخص الذي تريد عرض نقاطه')
        .setRequired(false)
    ),
  new SlashCommandBuilder()
    .setName('top')
    .setDescription('عرض قائمة أكثر الأشخاص نقاطاً'),
  new SlashCommandBuilder()
    .setName('removepoints')
    .setDescription('إزالة نقاط من شخص')
    .addUserOption(option => option.setName('user').setDescription('الشخص').setRequired(true))
    .addIntegerOption(option => option.setName('amount').setDescription('عدد النقاط').setRequired(true)),
  new SlashCommandBuilder()
    .setName('setadminrole')
    .setDescription('تحديد الرتبة المسموح لها بإزالة النقاط')
    .addRoleOption(option => option.setName('role').setDescription('الرتبة').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
].map(command => command.toJSON());

client.once('ready', async () => {
  console.log(`Logged in as ${client.user?.tag}!`);
  
  if (process.env.DISCORD_TOKEN && client.user) {
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
    try {
      console.log('Started refreshing application (/) commands.');
      await rest.put(
        Routes.applicationCommands(client.user.id),
        { body: commands },
      );
      console.log('Successfully reloaded application (/) commands.');
    } catch (error) {
      console.error('Error refreshing commands:', error);
    }
  }
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!db) return;

  const channel = message.channel;
  if (channel.isTextBased() && 'parentId' in channel) {
    if (channel.parentId === '1197960450420260914') {
      try {
        await db.run('INSERT OR IGNORE INTO users (id, points, message_count) VALUES (?, 0, 0)', message.author.id);
        await db.run('UPDATE users SET message_count = message_count + 1 WHERE id = ?', message.author.id);
        
        const userRow = await db.get('SELECT message_count, points FROM users WHERE id = ?', message.author.id);
        if (userRow && userRow.message_count >= 20) {
          await db.run('UPDATE users SET points = points + 1, message_count = message_count - 20 WHERE id = ?', message.author.id);
        }
      } catch (error) {
        console.error('Database error on messageCreate:', error);
      }
    }
  }
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (!db) return;

  const { commandName } = interaction;

  if (commandName === 'points') {
    if (interaction.channelId !== '1197960583748784158') {
      return interaction.reply({ content: 'لا يمكنك استخدام هذا الأمر إلا في الروم المخصص له.', ephemeral: true });
    }

    const targetUser = interaction.options.getUser('user') || interaction.user;
    const row = await db.get('SELECT points FROM users WHERE id = ?', targetUser.id);
    const points = row ? row.points : 0;

    const embed = new EmbedBuilder()
      .setColor('#2b2d31')
      .setDescription(`عــدد نــقـاطـك هـو ${points} نــقــطـة <:points:1490785543733252357>`);
    
    await interaction.reply({ embeds: [embed] });
  }

  if (commandName === 'top') {
    const topUsers = await db.all('SELECT id, points FROM users ORDER BY points DESC LIMIT 10');
    
    let description = '';
    for (let i = 0; i < topUsers.length; i++) {
      const user = topUsers[i];
      const isCommandUser = user.id === interaction.user.id;
      const line = `#${i + 1} ~ <@${user.id}>・${user.points} <:top:1490789460873576498>`;
      
      if (isCommandUser) {
        description += `**${line}**\n`;
      } else {
        description += `${line}\n`;
      }
      
      if (i < topUsers.length - 1) {
        description += `————————————————\n`;
      }
    }

    if (topUsers.length === 0) {
      description = 'لا يوجد أحد في القائمة بعد.';
    }

    const embed = new EmbedBuilder()
      .setColor('#2b2d31')
      .setDescription(description);

    await interaction.reply({ embeds: [embed] });
  }

  if (commandName === 'removepoints') {
    const adminRoleRow = await db.get('SELECT value FROM config WHERE key = ?', 'admin_role');
    const adminRoleId = adminRoleRow ? adminRoleRow.value : null;
    
    const member = interaction.member as any;
    const hasAdminPerm = member.permissions.has(PermissionFlagsBits.Administrator);
    const hasRole = adminRoleId && member.roles.cache.has(adminRoleId);
    
    if (!hasAdminPerm && !hasRole) {
      return interaction.reply({ content: 'ليس لديك صلاحية لاستخدام هذا الأمر.', ephemeral: true });
    }

    const targetUser = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('amount');

    if (!targetUser || amount === null) return;

    await db.run('UPDATE users SET points = MAX(0, points - ?) WHERE id = ?', amount, targetUser.id);
    
    await interaction.reply({ content: `تم إزالة ${amount} نقطة من <@${targetUser.id}> بنجاح.`, ephemeral: true });
  }

  if (commandName === 'setadminrole') {
    const role = interaction.options.getRole('role');
    if (!role) return;
    await db.run('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)', 'admin_role', role.id);
    await interaction.reply({ content: `تم تحديد الرتبة <@&${role.id}> بنجاح.`, ephemeral: true });
  }
});

async function startServer() {
  console.log('Starting server initialization...');
  try {
    await setupDB();
    console.log('Database setup complete.');

    if (process.env.DISCORD_TOKEN && process.env.DISCORD_TOKEN.trim() !== "") {
      client.login(process.env.DISCORD_TOKEN).catch(err => {
        console.error('Discord login error:', err);
      });
    } else {
      console.warn('DISCORD_TOKEN not found. Bot will not start.');
    }

    const app = express();
    const PORT = 3000;

    app.get("/api/health", (req, res) => {
      res.json({ status: "ok", botConnected: !!client.user });
    });

    app.get("/api/top", async (req, res) => {
      try {
        const topUsers = await db.all('SELECT id, points FROM users ORDER BY points DESC LIMIT 10');
        res.json(topUsers);
      } catch (error) {
        res.status(500).json({ error: 'Database error' });
      }
    });

    if (process.env.NODE_ENV !== "production") {
      console.log('Starting Vite in middleware mode...');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
      console.log('Vite middleware attached.');
    } else {
      const distPath = path.join(process.cwd(), 'dist');
      app.use(express.static(distPath));
      app.get('*', (req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('CRITICAL: Server failed to start:', error);
    process.exit(1);
  }
}

startServer();
