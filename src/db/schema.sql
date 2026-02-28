-- Discord Employees Database Schema
-- Run this in your Supabase SQL Editor

-- Enable vector extension for embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- Employees table
CREATE TABLE employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  project_dir TEXT NOT NULL,
  role_description TEXT,
  skills TEXT[],
  discord_channel_id TEXT,
  status TEXT DEFAULT 'idle',
  current_task TEXT,
  session_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Sessions table
CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  claude_session_id TEXT,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  last_activity TIMESTAMPTZ DEFAULT NOW(),
  message_count INT DEFAULT 0,
  status TEXT DEFAULT 'active'
);

-- Tasks table
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  discord_message_id TEXT,
  discord_thread_id TEXT,
  status TEXT DEFAULT 'pending',
  input TEXT NOT NULL,
  output TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  metadata JSONB
);

-- Employee memory table
CREATE TABLE employee_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  content TEXT NOT NULL,
  embedding vector(1536),
  importance INT DEFAULT 5,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

-- Pending actions table
CREATE TABLE pending_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  action_data JSONB NOT NULL,
  discord_message_id TEXT,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '1 hour')
);

-- Pending questions table
CREATE TABLE pending_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  discord_message_id TEXT,
  question_type TEXT NOT NULL,
  question_text TEXT NOT NULL,
  options JSONB,
  context JSONB,
  status TEXT DEFAULT 'pending',
  answer TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '30 minutes'),
  answered_at TIMESTAMPTZ
);

-- User preferences table
CREATE TABLE user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  confidence INT DEFAULT 100,
  source TEXT DEFAULT 'explicit',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(category, key)
);

-- Decision rules table
CREATE TABLE decision_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_type TEXT NOT NULL,
  trigger_pattern TEXT NOT NULL,
  action TEXT NOT NULL,
  default_answer TEXT,
  category TEXT,
  priority INT DEFAULT 50,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Decision history table
CREATE TABLE decision_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_text TEXT NOT NULL,
  question_embedding vector(1536),
  answer TEXT,
  employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  source TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for vector search
CREATE INDEX idx_employee_memory_embedding ON employee_memory USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
CREATE INDEX idx_decision_history_embedding ON decision_history USING ivfflat (question_embedding vector_cosine_ops) WITH (lists = 100);

-- Indexes for common queries
CREATE INDEX idx_sessions_employee_id ON sessions(employee_id);
CREATE INDEX idx_sessions_status ON sessions(status);
CREATE INDEX idx_tasks_employee_id ON tasks(employee_id);
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_employee_memory_employee_id ON employee_memory(employee_id);
CREATE INDEX idx_employee_memory_type ON employee_memory(type);
CREATE INDEX idx_pending_actions_employee_id ON pending_actions(employee_id);
CREATE INDEX idx_pending_actions_status ON pending_actions(status);
CREATE INDEX idx_pending_questions_employee_id ON pending_questions(employee_id);
CREATE INDEX idx_pending_questions_status ON pending_questions(status);
CREATE INDEX idx_decision_rules_rule_type ON decision_rules(rule_type);
CREATE INDEX idx_decision_history_employee_id ON decision_history(employee_id);

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at triggers
CREATE TRIGGER update_employees_updated_at
  BEFORE UPDATE ON employees
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_preferences_updated_at
  BEFORE UPDATE ON user_preferences
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Row Level Security (RLS) Policies
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE pending_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE pending_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE decision_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE decision_history ENABLE ROW LEVEL SECURITY;

-- Service role can do everything (for backend operations)
-- Using unique policy names to avoid conflicts with existing schemas
CREATE POLICY "discord_employees_service_role" ON employees
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "discord_sessions_service_role" ON sessions
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "discord_tasks_service_role" ON tasks
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "discord_employee_memory_service_role" ON employee_memory
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "discord_pending_actions_service_role" ON pending_actions
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "discord_pending_questions_service_role" ON pending_questions
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "discord_user_preferences_service_role" ON user_preferences
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "discord_decision_rules_service_role" ON decision_rules
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "discord_decision_history_service_role" ON decision_history
  FOR ALL TO service_role USING (true) WITH CHECK (true);
