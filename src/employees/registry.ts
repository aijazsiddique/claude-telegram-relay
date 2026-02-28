import { supabase } from '../db/supabase';
import { Employee } from './types';

const DEFAULT_EMPLOYEES = [
  {
    name: 'Researcher',
    slug: 'researcher',
    project_dir: process.env.EMPLOYEES_DIR + '/researcher' || './employees/researcher',
    role_description: 'Market research, competitor analysis, data gathering',
    skills: ['research', 'analysis', 'summarization'],
    status: 'idle' as const
  },
  {
    name: 'Coder',
    slug: 'coder',
    project_dir: process.env.EMPLOYEES_DIR + '/coder' || './employees/coder',
    role_description: 'Writing code, debugging, refactoring, technical implementation',
    skills: ['coding', 'debugging', 'testing', 'architecture'],
    status: 'idle' as const
  },
  {
    name: 'Content',
    slug: 'content',
    project_dir: process.env.EMPLOYEES_DIR + '/content' || './employees/content',
    role_description: 'Blog posts, social media, newsletters, documentation',
    skills: ['writing', 'editing', 'storytelling', 'seo'],
    status: 'idle' as const
  },
  {
    name: 'Assistant',
    slug: 'assistant',
    project_dir: process.env.EMPLOYEES_DIR + '/assistant' || './employees/assistant',
    role_description: 'General tasks, scheduling, reminders, coordination',
    skills: ['organization', 'communication', 'scheduling'],
    status: 'idle' as const
  }
];

export async function initializeEmployees() {
  for (const emp of DEFAULT_EMPLOYEES) {
    const { data: existing } = await supabase
      .from('employees')
      .select('id')
      .eq('slug', emp.slug)
      .single();

    if (!existing) {
      await supabase.from('employees').insert(emp);
      console.log(`Created employee: ${emp.name}`);
    }
  }
}

export async function getEmployee(slug: string): Promise<Employee> {
  const { data, error } = await supabase
    .from('employees')
    .select('*')
    .eq('slug', slug)
    .single();

  if (error) throw new Error(`Employee not found: ${slug}`);
  return data;
}

export async function getAllEmployees(): Promise<Employee[]> {
  const { data, error } = await supabase
    .from('employees')
    .select('*')
    .order('name');

  if (error) throw error;
  return data || [];
}

export async function updateEmployee(id: string, updates: Partial<Employee>): Promise<Employee> {
  const { data, error } = await supabase
    .from('employees')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function createTask(employeeId: string, discordMessageId: string, input: string) {
  const { data, error } = await supabase
    .from('tasks')
    .insert({
      employee_id: employeeId,
      discord_message_id: discordMessageId,
      input,
      status: 'pending'
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateTask(taskId: string, status: string, output?: string) {
  const updates: Record<string, unknown> = {
    status,
    completed_at: status === 'completed' ? new Date().toISOString() : null
  };
  if (output) updates.output = output;

  const { error } = await supabase
    .from('tasks')
    .update(updates)
    .eq('id', taskId);

  if (error) throw error;
}

export async function getRecentTasks(limit: number = 10) {
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

export async function cancelTask(taskId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('tasks')
    .update({ status: 'cancelled' })
    .eq('id', taskId)
    .eq('status', 'pending') // Can only cancel pending tasks
    .select()
    .single();

  if (error) return false;
  return !!data;
}

export async function resetEmployeeSession(employeeId: string): Promise<void> {
  // End any active sessions
  await supabase
    .from('sessions')
    .update({ status: 'ended' })
    .eq('employee_id', employeeId)
    .eq('status', 'active');

  // Reset employee status
  await supabase
    .from('employees')
    .update({
      status: 'idle',
      current_task: null,
      session_id: null,
      updated_at: new Date().toISOString()
    })
    .eq('id', employeeId);
}

export async function addEmployeeMemory(
  employeeId: string,
  content: string,
  type: 'fact' | 'goal' | 'preference' | 'task' = 'fact',
  importance: number = 5
): Promise<void> {
  await supabase
    .from('employee_memory')
    .insert({
      employee_id: employeeId,
      type,
      content,
      importance
    });
}

export async function getEmployeeMemories(employeeId: string, limit: number = 20) {
  const { data, error } = await supabase
    .from('employee_memory')
    .select('*')
    .eq('employee_id', employeeId)
    .order('importance', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

// Create a new employee
export async function createEmployee(data: {
  name: string;
  slug: string;
  role_description?: string;
  skills?: string[];
  project_dir?: string;
}): Promise<Employee> {
  const employeesDir = process.env.EMPLOYEES_DIR || './employees';

  const employee = {
    name: data.name,
    slug: data.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
    project_dir: data.project_dir || `${employeesDir}/${data.slug}`,
    role_description: data.role_description || 'General assistant',
    skills: data.skills || [],
    status: 'idle' as const
  };

  const { data: result, error } = await supabase
    .from('employees')
    .insert(employee)
    .select()
    .single();

  if (error) throw new Error(`Failed to create employee: ${error.message}`);
  return result;
}

// Delete an employee
export async function deleteEmployee(slug: string): Promise<boolean> {
  const { error } = await supabase
    .from('employees')
    .delete()
    .eq('slug', slug);

  if (error) return false;
  return true;
}

// Check if employee exists
export async function employeeExists(slug: string): Promise<boolean> {
  const { data } = await supabase
    .from('employees')
    .select('id')
    .eq('slug', slug)
    .single();

  return !!data;
}
