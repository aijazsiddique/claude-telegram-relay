// Discord Gateway Module
// Exports all Discord-related functionality

export { client, registerCommands, login, shutdown } from './client';
export { commands } from './commands';

// Event handlers
export { setupReadyHandler } from './events/ready';
export { setupMessageHandler, handleMessageCreate } from './events/messageCreate';
export { setupInteractionHandler, handleInteraction } from './events/interactionCreate';

// UI components
export {
  createEmployeeEmbed,
  createActionEmbed,
  createQuestionEmbed,
  createTaskEmbed,
  createErrorEmbed,
  createSuccessEmbed
} from './ui/embeds';

export {
  createStatusEmbed,
  createDetailedStatusEmbed,
  createWorkingStatusEmbed,
  createIdleStatusEmbed,
  createWaitingApprovalEmbed
} from './ui/status';

export {
  handleQuestionAnswer,
  handleActionApproval,
  createQuestionButtons,
  createActionButtons,
  createCancelButton,
  createQuickResponseButtons,
  createEmployeeSelectButtons
} from './ui/buttons';

/**
 * Initialize all Discord event handlers
 */
export function initializeDiscordHandlers() {
  const { setupReadyHandler } = require('./events/ready');
  const { setupMessageHandler } = require('./events/messageCreate');
  const { setupInteractionHandler } = require('./events/interactionCreate');

  setupReadyHandler();
  setupMessageHandler();
  setupInteractionHandler();

  console.log('Discord event handlers initialized');
}
