import 'dotenv/config';
import { client, registerCommands } from './discord/client';
import { setupReadyHandler } from './discord/events/ready';
import { handleInteraction } from './discord/events/interactionCreate';
import { handleMessageCreate } from './discord/events/messageCreate';
import { initializeEmployees } from './employees/registry';
import { mainAI } from './manager';
import { supabase } from './db/supabase';

async function main() {
  console.log('🚀 Starting Discord AI Employees...');

  // Check required environment variables
  if (!process.env.DISCORD_BOT_TOKEN) {
    console.error('❌ DISCORD_BOT_TOKEN is required in .env');
    process.exit(1);
  }
  if (!process.env.DISCORD_CLIENT_ID) {
    console.error('❌ DISCORD_CLIENT_ID is required in .env');
    process.exit(1);
  }

  // Initialize Main AI Manager
  console.log('📚 Loading preferences and rules...');
  try {
    await mainAI.initialize();
  } catch (error) {
    console.error('⚠️ Failed to load preferences (continuing anyway):', error);
  }

  // Initialize default employees in database
  console.log('👥 Initializing employees...');
  try {
    await initializeEmployees();
  } catch (error) {
    console.error('⚠️ Failed to initialize employees (continuing anyway):', error);
  }

  // Set up Discord event handlers
  setupReadyHandler();
  client.on('interactionCreate', handleInteraction);
  client.on('messageCreate', async (message) => {
    try {
      await handleMessageCreate(message);
    } catch (error) {
      console.error('Message handling error:', error);
    }
  });

  // Login to Discord
  console.log('🔌 Connecting to Discord...');
  try {
    await client.login(process.env.DISCORD_BOT_TOKEN);
  } catch (error) {
    console.error('❌ Failed to login to Discord:', error);
    process.exit(1);
  }

  console.log('✅ Discord AI Employees is running!');
}

process.on('SIGINT', async () => {
  console.log('\nShutting down...');
  client.destroy();
  process.exit(0);
});

main().catch(console.error);
