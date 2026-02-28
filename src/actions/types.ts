export type ActionType =
  | 'git_push_main'
  | 'git_push'
  | 'git_reset'
  | 'delete_file'
  | 'delete_folder'
  | 'send_email'
  | 'send_message'
  | 'drop_table'
  | 'run_command'
  | 'api_call';

export interface ActionDefinition {
  type: ActionType;
  description: string;
  requiresApproval: boolean;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

export const ACTION_DEFINITIONS: Record<ActionType, ActionDefinition> = {
  git_push_main: {
    type: 'git_push_main',
    description: 'Push to main/master branch',
    requiresApproval: true,
    riskLevel: 'critical'
  },
  git_push: {
    type: 'git_push',
    description: 'Push to a branch',
    requiresApproval: true,
    riskLevel: 'medium'
  },
  git_reset: {
    type: 'git_reset',
    description: 'Reset git state',
    requiresApproval: true,
    riskLevel: 'high'
  },
  delete_file: {
    type: 'delete_file',
    description: 'Delete a file',
    requiresApproval: true,
    riskLevel: 'medium'
  },
  delete_folder: {
    type: 'delete_folder',
    description: 'Delete a folder',
    requiresApproval: true,
    riskLevel: 'high'
  },
  send_email: {
    type: 'send_email',
    description: 'Send an email',
    requiresApproval: true,
    riskLevel: 'medium'
  },
  send_message: {
    type: 'send_message',
    description: 'Send a message externally',
    requiresApproval: true,
    riskLevel: 'medium'
  },
  drop_table: {
    type: 'drop_table',
    description: 'Drop a database table',
    requiresApproval: true,
    riskLevel: 'critical'
  },
  run_command: {
    type: 'run_command',
    description: 'Run a shell command',
    requiresApproval: true,
    riskLevel: 'high'
  },
  api_call: {
    type: 'api_call',
    description: 'Make an external API call',
    requiresApproval: false,
    riskLevel: 'low'
  }
};

export function requiresApproval(actionType: ActionType): boolean {
  return ACTION_DEFINITIONS[actionType]?.requiresApproval ?? true;
}

export function getRiskLevel(actionType: ActionType): string {
  return ACTION_DEFINITIONS[actionType]?.riskLevel ?? 'medium';
}

export function getActionDefinition(actionType: ActionType): ActionDefinition | undefined {
  return ACTION_DEFINITIONS[actionType];
}

export function getAllActionDefinitions(): ActionDefinition[] {
  return Object.values(ACTION_DEFINITIONS);
}

export function getActionsByRiskLevel(riskLevel: ActionDefinition['riskLevel']): ActionDefinition[] {
  return Object.values(ACTION_DEFINITIONS).filter(def => def.riskLevel === riskLevel);
}
