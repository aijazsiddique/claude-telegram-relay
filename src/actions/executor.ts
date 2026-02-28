import { exec } from 'child_process';
import { promisify } from 'util';
import { PendingAction } from '../employees/types';
import { supabase } from '../db/supabase';

const execAsync = promisify(exec);

export interface ExecutionResult {
  success: boolean;
  output?: string;
  error?: string;
}

export async function executeAction(action: PendingAction): Promise<ExecutionResult> {
  const { action_type, action_data } = action;

  try {
    let result: { stdout: string; stderr: string };

    switch (action_type) {
      case 'git_push_main':
        result = await execAsync('git push origin main', {
          cwd: action_data.projectDir as string
        });
        break;

      case 'git_push':
        result = await execAsync(`git push ${action_data.remote || 'origin'} ${action_data.branch || 'main'}`, {
          cwd: action_data.projectDir as string
        });
        break;

      case 'delete_file':
        result = await execAsync(`rm "${action_data.filePath}"`);
        break;

      case 'delete_folder':
        result = await execAsync(`rm -rf "${action_data.folderPath}"`);
        break;

      case 'send_email':
        // Would integrate with email service
        return { success: false, error: 'Email sending not implemented' };

      case 'send_message':
        // Would integrate with messaging service
        return { success: false, error: 'External messaging not implemented' };

      case 'drop_table':
        // This would require careful implementation with proper validation
        return { success: false, error: 'Database operations require direct implementation' };

      case 'run_command':
        result = await execAsync(action_data.command as string, {
          cwd: action_data.cwd as string,
          timeout: 60000 // 1 minute timeout
        });
        break;

      case 'api_call':
        // API calls are generally safe and don't need execution
        return { success: false, error: 'API calls should be made directly, not through action system' };

      default:
        return { success: false, error: `Unknown action type: ${action_type}` };
    }

    // Log execution
    await supabase.from('action_logs').insert({
      action_id: action.id,
      result: 'success',
      output: result.stdout
    });

    return { success: true, output: result.stdout };
  } catch (error: any) {
    // Log error
    await supabase.from('action_logs').insert({
      action_id: action.id,
      result: 'error',
      output: error.message
    });

    return { success: false, error: error.message };
  }
}

export async function executeAndNotify(action: PendingAction): Promise<ExecutionResult> {
  const result = await executeAction(action);

  // Update Discord message with result
  if (action.discord_message_id) {
    try {
    // Would update the message with execution result
    // This would require importing the Discord client and fetching the channel
    console.log(`Action ${action.id} executed:`, result.success ? 'success' : 'failed');
    } catch (notifyError) {
      console.error('Failed to notify about action result:', notifyError);
    }
  }

  return result;
}

export async function executeApprovedActions(): Promise<number> {
  // Get all approved but not yet executed actions
  const { data: actions, error } = await supabase
    .from('pending_actions')
    .select('*')
    .eq('status', 'approved')
    .is('executed_at', null);

  if (error || !actions) {
    return 0;
  }

  let executedCount = 0;

  for (const action of actions) {
    const result = await executeAction(action);

    // Mark as executed
    await supabase
      .from('pending_actions')
      .update({
        executed_at: new Date().toISOString(),
        execution_result: result.success ? 'success' : 'failed'
      })
      .eq('id', action.id);

    if (result.success) {
      executedCount++;
    }
  }

  return executedCount;
}

export function validateActionData(actionType: string, actionData: Record<string, unknown>): { valid: boolean; error?: string } {
  switch (actionType) {
    case 'git_push_main':
    case 'git_push':
      if (!actionData.projectDir) {
        return { valid: false, error: 'projectDir is required for git operations' };
      }
      break;

    case 'delete_file':
      if (!actionData.filePath) {
        return { valid: false, error: 'filePath is required for file deletion' };
      }
      break;

    case 'delete_folder':
      if (!actionData.folderPath) {
        return { valid: false, error: 'folderPath is required for folder deletion' };
      }
      break;

    case 'run_command':
      if (!actionData.command) {
        return { valid: false, error: 'command is required for shell execution' };
      }
      break;

    case 'send_email':
      if (!actionData.to || !actionData.subject || !actionData.body) {
        return { valid: false, error: 'to, subject, and body are required for email' };
      }
      break;
  }

  return { valid: true };
}
