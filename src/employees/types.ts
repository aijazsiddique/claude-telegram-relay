export type EmployeeStatus = 'idle' | 'working' | 'waiting_approval';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'blocked';
export type QuestionType = 'choice' | 'multiselect' | 'text' | 'plan_approval';
export type DecisionAction = 'auto_answer' | 'escalate' | 'learn';

export interface Employee {
  id: string;
  name: string;
  slug: string;
  project_dir: string;
  role_description?: string;
  skills?: string[];
  discord_channel_id?: string;
  status: EmployeeStatus;
  current_task?: string;
  session_id?: string;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: string;
  employee_id: string;
  claude_session_id?: string;
  started_at: string;
  last_activity: string;
  message_count: number;
  status: 'active' | 'ended';
}

export interface Task {
  id: string;
  employee_id: string;
  discord_message_id?: string;
  discord_thread_id?: string;
  status: TaskStatus;
  input: string;
  output?: string;
  created_at: string;
  started_at?: string;
  completed_at?: string;
  metadata?: Record<string, unknown>;
}

export interface EmployeeMemory {
  id: string;
  employee_id: string;
  type: 'fact' | 'goal' | 'preference' | 'task';
  content: string;
  embedding?: number[];
  importance: number;
  created_at: string;
  expires_at?: string;
}

export interface PendingAction {
  id: string;
  employee_id: string;
  action_type: string;
  action_data: Record<string, unknown>;
  discord_message_id?: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  created_at: string;
  expires_at: string;
}

export interface PendingQuestion {
  id: string;
  employee_id: string;
  discord_message_id?: string;
  question_type: QuestionType;
  question_text: string;
  options?: Array<{ label: string; value: string }>;
  context?: Record<string, unknown>;
  status: 'pending' | 'answered' | 'expired';
  answer?: string;
  created_at: string;
  expires_at: string;
  answered_at?: string;
}

export interface UserPreference {
  id: string;
  category: string;
  key: string;
  value: string;
  confidence: number;
  source: 'explicit' | 'learned' | 'default';
  created_at: string;
  updated_at: string;
}

export interface DecisionRule {
  id: string;
  rule_type: 'auto_approve' | 'always_ask' | 'learn';
  trigger_pattern: string;
  action: string;
  default_answer?: string;
  category?: string;
  priority: number;
  created_at: string;
}

export interface Decision {
  action: DecisionAction;
  answer?: string;
  confidence?: number;
  reason?: string;
}

export interface RouteResult {
  employee: Employee | Employee[];
  prompt: string;
  context: RoutingContext;
}

export interface RoutingContext {
  channelId: string;
  channelName?: string;
  threadId?: string;
  userId: string;
  isCommand: boolean;
  commandName?: string;
  mentions?: string[];
}
