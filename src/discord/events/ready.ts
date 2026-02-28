import { client, registerCommands } from '../client';

export function setupReadyHandler() {
  // Use clientReady instead of ready (discord.js v15 compatibility)
  client.once('clientReady', async () => {
    console.log(`Logged in as ${client.user?.tag}`);

    try {
      await registerCommands();
    } catch (error) {
      console.error('Failed to register commands on ready:', error);
    }

    client.user?.setActivity('Ready to work', { type: 'WATCHING' });
    console.log('Discord bot is ready and watching for commands');
  });
}
