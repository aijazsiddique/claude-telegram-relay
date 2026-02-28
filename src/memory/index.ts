import { EmployeeMemory } from '../employees/types';
import { supabase } from '../db/supabase';
import { generateEmbedding, searchSimilar } from './semantic';
import { buildContext } from './context';

export { generateEmbedding, searchSimilar, buildContext };

export async function storeMemory(
  employeeId: string,
  type: EmployeeMemory['type'],
  content: string,
  importance: number = 5
): Promise<EmployeeMemory> {
  const embedding = await generateEmbedding(content);

  const { data, error } = await supabase
    .from('employee_memory')
    .insert({
      employee_id: employeeId,
      type,
      content,
      embedding,
      importance
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getEmployeeMemories(
  employeeId: string,
  limit: number = 20
): Promise<EmployeeMemory[]> {
  const { data, error } = await supabase
    .from('employee_memory')
    .select('*')
    .eq('employee_id', employeeId)
    .order('importance', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

export async function searchEmployeeMemory(
  employeeId: string,
  query: string,
  limit: number = 5
): Promise<EmployeeMemory[]> {
  return searchSimilar(query, { employeeId, limit });
}

export async function getSharedMemory(limit: number = 10): Promise<EmployeeMemory[]> {
  // Get "company" memories shared across all employees
  const { data, error } = await supabase
    .from('employee_memory')
    .select('*')
    .is('employee_id', null) // null employee_id = shared
    .order('importance', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

export async function deleteMemory(memoryId: string): Promise<void> {
  const { error } = await supabase
    .from('employee_memory')
    .delete()
    .eq('id', memoryId);

  if (error) throw error;
}

export async function updateMemoryImportance(
  memoryId: string,
  importance: number
): Promise<void> {
  const { error } = await supabase
    .from('employee_memory')
    .update({ importance })
    .eq('id', memoryId);

  if (error) throw error;
}

export async function getMemoriesByType(
  employeeId: string,
  type: EmployeeMemory['type']
): Promise<EmployeeMemory[]> {
  const { data, error } = await supabase
    .from('employee_memory')
    .select('*')
    .eq('employee_id', employeeId)
    .eq('type', type)
    .order('importance', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function getRecentMemories(
  employeeId: string,
  days: number = 7,
  limit: number = 20
): Promise<EmployeeMemory[]> {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const { data, error } = await supabase
    .from('employee_memory')
    .select('*')
    .eq('employee_id', employeeId)
    .gte('created_at', startDate.toISOString())
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}
