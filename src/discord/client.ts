import { Client, GatewayIntentBits, REST, Routes, RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';
import { commands } from './commands';

const CLIENT_ID = process.env.DISCORD_CLIENT_ID!;
const GUILD_ID = process.env.DISCORD_GUILD_ID!;
const TOKEN = process.env.DISCORD_BOT_TOKEN!;

export const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageTyping,
  ],
});

export async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  const commandData = commands.map(cmd => cmd.toJSON() as RESTPostAPIChatInputApplicationCommandsJSONBody);

  try {
    if (GUILD_ID) {
      await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commandData });
      console.log(`Registered ${commands.length} guild commands to ${GUILD_ID}`);
    } else {
      await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commandData });
      console.log(`Registered ${commands.length} global commands`);
    }
  } catch (error) {
    console.error('Failed to register commands:', error);
    throw error;
  }
}

export async function login() {
  await client.login(TOKEN);
  return new Promise<void>((resolve) => {
    client.once('ready', () => resolve());
  });
}

export async function shutdown() {
  client.destroy();
  console.log('Discord client shutdown');
}
