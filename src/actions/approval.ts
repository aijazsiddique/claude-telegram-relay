import { supabase } from '../db/supabase';
import { PendingAction, Employee } from '../employees/types';
import { client } from '../discord/client';
import { createActionEmbed } from '../discord/ui/embeds';
import { createActionButtons } from '../discord/ui/buttons';

const ACTIONS_CHANNEL_ID = process.env.DISCORD_ACTIONS_CHANNEL_ID;

export async function createAction(
  employee: Employee,
  actionType: string,
  actionData: Record<string, unknown>
): Promise<PendingAction> {
  const { data, error } = await supabase
    .from('pending_actions')
    .insert({
      employee_id: employee.id,
      action_type: actionType,
      action_data: actionData,
      status: 'pending'
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function requestApproval(action: PendingAction): Promise<void> {
  if (!ACTIONS_CHANNEL_ID) {
    console.warn('No actions channel configured, auto-approving');
    await approveAction(action.id);
    return;
  }

  try {
    const channel = await client.channels.fetch(ACTIONS_CHANNEL_ID);
    if (!channel?.isTextBased()) {
      console.warn('Actions channel not found or not text-based, auto-approving');
      await approveAction(action.id);
      return;
    }

    const embed = createActionEmbed(action);
    const buttons = createActionButtons(action.id);

    const message = await channel.send({
      embeds: [embed],
      components: [buttons]
    });

    // Update action with message ID
    await supabase
      .from('pending_actions')
      .update({ discord_message_id: message.id })
      .eq('id', action.id);
  } catch (error) {
    console.error('Failed to request approval:', error);
    // Auto-approve on error to not block the employee
    await approveAction(action.id);
  }
}

export async function approveAction(actionId: string): Promise<void> {
  const { error } = await supabase
    .from('pending_actions')
    .update({ status: 'approved' })
    .eq('id', actionId);

  if (error) throw error;
}

export async function rejectAction(actionId: string): Promise<void> {
  const { error } = await supabase
    .from('pending_actions')
    .update({ status: 'rejected' })
    .eq('id', actionId);

  if (error) throw error;
}

export async function waitForApproval(
  actionId: string,
  timeoutMs: number = 3600000
): Promise<'approved' | 'rejected' | 'expired'> {
  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const { data } = await supabase
      .from('pending_actions')
      .select('status')
      .eq('id', actionId)
      .single();

    if (data?.status === 'approved') return 'approved';
    if (data?.status === 'rejected') return 'rejected';

    // Poll every 2 seconds
    await new Promise(r => setTimeout(r, 2000));
  }

  await supabase
    .from('pending_actions')
    .update({ status: 'expired' })
    .eq('id', actionId);

  return 'expired';
}

export async function getPendingActions(employeeId?: string): Promise<PendingAction[]> {
  let query = supabase
    .from('pending_actions')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (employeeId) {
    query = query.eq('employee_id', employeeId);
  }

  const { data, error } = await query;

  if (error) throw error;
  return data || [];
}

export async function getActionById(actionId: string): Promise<PendingAction | null> {
  const { data, error } = await supabase
    .from('pending_actions')
    .select('*')
    .eq('id', actionId)
    .single();

  if (error) return null;
  return data;
}

export async function cleanupExpiredActions(): Promise<number> {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from('pending_actions')
    .update({ status: 'expired' })
    .eq('status', 'pending')
    .lt('expires_at', now)
    .select('id');

  if (error) {
    console.error('Failed to cleanup expired actions:', error);
    return 0;
  }

  return data?.length || 0;
}
