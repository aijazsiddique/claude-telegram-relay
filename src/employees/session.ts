import { supabase } from '../db/supabase';
import { Session } from './types';

export async function getActiveSession(employeeId: string): Promise<Session | null> {
  const { data } = await supabase
    .from('sessions')
    .select('*')
    .eq('employee_id', employeeId)
    .eq('status', 'active')
    .order('last_activity', { ascending: false })
    .limit(1)
    .single();

  return data;
}

export async function createSession(employeeId: string, claudeSessionId?: string): Promise<Session> {
  const { data, error } = await supabase
    .from('sessions')
    .insert({
      employee_id: employeeId,
      claude_session_id: claudeSessionId,
      status: 'active'
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateSessionActivity(sessionId: string): Promise<void> {
  await supabase
    .from('sessions')
    .update({
      last_activity: new Date().toISOString(),
      message_count: supabase.rpc('increment_message_count', { session_id: sessionId })
    })
    .eq('id', sessionId);
}

export async function endSession(sessionId: string): Promise<void> {
  await supabase
    .from('sessions')
    .update({ status: 'ended' })
    .eq('id', sessionId);
}

export async function expireOldSessions(maxAgeMs: number = 24 * 60 * 60 * 1000): Promise<void> {
  const cutoff = new Date(Date.now() - maxAgeMs).toISOString();

  await supabase
    .from('sessions')
    .update({ status: 'ended' })
    .eq('status', 'active')
    .lt('last_activity', cutoff);
}
