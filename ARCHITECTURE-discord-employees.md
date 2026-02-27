# Discord AI Employees — Full Architecture

> A multi-agent system where specialized Claude instances work as "employees" in Discord, each with their own project folder, memory, and capabilities.

---

## 1. System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                          DISCORD SERVER                             │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌───────┐ │
│  │#announce │  │ #team    │  │ #quick   │  │ #actions │  │ #logs │ │
│  │          │  │ (forum)  │  │          │  │(escalated│  │(auto- │ │
│  │          │  │          │  │          │  │  only)   │  │decisions)│
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘  └───┬───┘ │
└───────┼─────────────┼─────────────┼─────────────┼────────────┼─────┘
        │             │             │             │            │
        └─────────────┴──────┬──────┴─────────────┘            │
                             │                                 │
                    ┌────────▼────────┐                        │
                    │  DISCORD RELAY  │◄───────────────────────┘
                    │    (Bun app)    │
                    └────────┬────────┘
                             │
                    ┌────────▼────────┐
                    │   MAIN AI       │
                    │   (Manager)     │
                    │                 │
                    │ • Knows your    │
                    │   preferences   │
                    │ • Auto-answers  │
                    │   90% of        │
                    │   questions     │
                    │ • Escalates     │
                    │   to #actions   │
                    └────────┬────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
        ▼                    ▼                    ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│   EMPLOYEE    │   │   EMPLOYEE    │   │   EMPLOYEE    │
│   Researcher  │   │    Coder      │   │   Content     │
├───────────────┤   ├───────────────┤   ├───────────────┤
│ Claude CLI    │   │ Claude CLI    │   │ Claude CLI    │
│ ~/research/   │   │ ~/my-app/     │   │ ~/content/    │
│ session-r1    │   │ session-c1    │   │ session-w1    │
│ role: research│   │ role: code    │   │ role: writing │
└───────┬───────┘   └───────┬───────┘   └───────┬───────┘
        │                   │                   │
        └───────────────────┼───────────────────┘
                            │
                   ┌────────▼────────┐
                   │    SUPABASE     │
                   │   (Database)    │
                   ├─────────────────┤
                   │ • employees     │
                   │ • sessions      │
                   │ • messages      │
                   │ • memory        │
                   │ • tasks         │
                   │ • embeddings    │
                   │ • preferences   │
                   │ • decision_rules│
                   │ • decision_logs │
                   └─────────────────┘
```

**Key Addition:** Main AI Manager sits between Discord and Employees, intercepting questions and auto-answering based on your preferences. Only escalates to `#actions` for high-stakes decisions.

---

## 2. Core Components

### 2.1 Discord Bot (Gateway)

**Responsibilities:**
- Listen to messages across channels
- Handle slash commands
- Manage forum threads
- Update bot status per employee
- Send approval buttons for actions

**Tech:** `discord.js` or `@discordjs/bits`

**Events to handle:**
```typescript
// Slash commands
interactionCreate (command: /research, /code, /content, /all)

// Messages in channels
messageCreate (in #quick-commands, prefix routing)

// Forum threads
messageCreate (in #team forum threads, route by thread owner)

// Button interactions
interactionCreate (approve/reject actions)
```

---

### 2.2 Employee Registry

**Database table: `employees`**

```sql
CREATE TABLE employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,                    -- "Researcher"
  slug TEXT UNIQUE NOT NULL,             -- "researcher"
  project_dir TEXT NOT NULL,             -- "/Users/you/projects/research"
  role_description TEXT,                 -- "Market research, competitor analysis"
  skills TEXT[],                         -- ["research", "analysis", "summarization"]
  discord_channel_id TEXT,               -- Thread ID in #team forum (optional)
  status TEXT DEFAULT 'idle',            -- 'idle' | 'working' | 'waiting_approval'
  current_task TEXT,                     -- What they're working on
  session_id TEXT,                       -- Claude session ID
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Default Employees:**

| Name | Slug | Project Dir | Role |
|------|------|-------------|------|
| Researcher | researcher | ~/employees/research | Market research, data gathering, analysis |
| Coder | coder | ~/employees/coder | Writing code, debugging, refactoring |
| Content | content | ~/employees/content | Blog posts, social media, newsletters |
| Assistant | assistant | ~/employees/assistant | General tasks, scheduling, reminders |

---

### 2.3 Session Manager

**Database table: `sessions`**

```sql
CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES employees(id),
  claude_session_id TEXT,                -- Claude CLI session ID (--resume)
  started_at TIMESTAMPTZ DEFAULT NOW(),
  last_activity TIMESTAMPTZ DEFAULT NOW(),
  message_count INT DEFAULT 0,
  status TEXT DEFAULT 'active'           -- 'active' | 'ended'
);
```

**Behavior:**
- Each employee has ONE active session at a time
- Sessions persist across restarts
- `--resume` flag keeps conversation context
- Sessions auto-end after 24h of inactivity (configurable)

---

### 2.4 Message Router

**Routing Logic:**

```typescript
type RouteResult = {
  employee: Employee | Employee[];
  prompt: string;
  context: RoutingContext;
};

function routeMessage(message: DiscordMessage): RouteResult {
  // Priority 1: Slash commands
  if (message.isCommand()) {
    return routeByCommand(message);
  }

  // Priority 2: @mentions in message
  const mentions = extractMentions(message.content);
  if (mentions.length > 0) {
    return routeByMention(message, mentions);
  }

  // Priority 3: Forum thread ownership
  if (message.channel.isThread()) {
    return routeByThreadOwner(message);
  }

  // Priority 4: Prefix in #quick-commands
  if (message.channel.name === 'quick-commands') {
    return routeByPrefix(message);
  }

  // Fallback: General assistant
  return routeToAssistant(message);
}

// Command routing
function routeByCommand(message) {
  switch (message.commandName) {
    case 'research': return { employee: getEmployee('researcher'), ... };
    case 'code': return { employee: getEmployee('coder'), ... };
    case 'content': return { employee: getEmployee('content'), ... };
    case 'all': return { employee: getAllEmployees(), ... }; // Broadcast
  }
}
```

---

### 2.5 Claude Client (Multi-Employee)

**Key difference from current relay:** Each employee spawns in their own folder.

```typescript
async function callEmployee(
  employee: Employee,
  prompt: string,
  options?: { images?: string[] }
): Promise<string> {
  const args = [
    CLAUDE_PATH,
    "-p", prompt,
    "--output-format", "text"
  ];

  // Resume session if exists
  if (employee.session_id) {
    args.push("--resume", employee.session_id);
  }

  const proc = spawn(args, {
    cwd: employee.project_dir,  // <-- KEY: Each employee has own folder
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      // Employee-specific env vars if needed
    }
  });

  const output = await proc.stdout.text();
  const sessionId = extractSessionId(output);

  // Update employee session
  await updateEmployee(employee.id, {
    session_id: sessionId,
    status: 'idle',
    current_task: null,
    updated_at: new Date()
  });

  return output;
}
```

---

### 2.6 Memory System (Enhanced)

**New table: `employee_memory`**

```sql
CREATE TABLE employee_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES employees(id),
  type TEXT NOT NULL,                    -- 'fact' | 'goal' | 'preference' | 'task'
  content TEXT NOT NULL,
  embedding vector(1536),
  importance INT DEFAULT 5,              -- 1-10 scale
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ                 -- Optional expiration
);

-- Employee-specific semantic search
CREATE INDEX idx_employee_memory_embedding
ON employee_memory USING ivfflat (embedding vector_cosine_ops);
```

**Shared memory vs. Employee memory:**
- Each employee has their own memory (project-specific)
- Optional "company memory" shared across all employees
- Cross-employee memory search for collaboration

---

### 2.7 Task Queue & Status

**Database table: `tasks`**

```sql
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES employees(id),
  discord_message_id TEXT,               -- Original Discord message
  discord_thread_id TEXT,                -- Thread if created
  status TEXT DEFAULT 'pending',         -- 'pending' | 'in_progress' | 'completed' | 'failed'
  input TEXT NOT NULL,                   -- User's request
  output TEXT,                           -- Employee's response
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  metadata JSONB                         -- Flexible storage for extras
);
```

**Status Updates in Discord:**
```
Employee Status:
🟢 Researcher: Idle
🟡 Coder: Working on "add dark mode toggle" (2m ago)
🟢 Content: Idle
🔵 Assistant: Waiting for approval on "send email to client"
```

---

### 2.8 Action Approval System

**For sensitive actions** (send email, delete files, push code, etc.)

**Database table: `pending_actions`**

```sql
CREATE TABLE pending_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES employees(id),
  action_type TEXT NOT NULL,             -- 'send_email' | 'push_code' | 'delete_file'
  action_data JSONB NOT NULL,            -- Details of the action
  discord_message_id TEXT,               -- Message with approval buttons
  status TEXT DEFAULT 'pending',         -- 'pending' | 'approved' | 'rejected' | 'expired'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '1 hour')
);
```

**Discord UI:**
```
⚠️ Action Required

Employee: Coder
Action: Push to main branch
Details:
  • Branch: feature/dark-mode
  • Commits: 3
  • Files changed: 5

[✅ Approve] [❌ Reject] [📝 Modify]
```

---

## 3. Discord Server Structure

### 3.1 Channel Layout

```
📁 MY AI TEAM
│
├── 📢 INFORMATION
│   ├── #welcome              -- Setup instructions, how to use
│   └── #announcements        -- System updates, daily briefings
│
├── 💬 QUICK ACCESS
│   ├── #quick-commands       -- Fast requests via /commands or prefixes
│   └── #actions              -- Approval requests (bot posts here)
│
├── 👥 TEAM (Forum Channel)
│   ├── 🧵 researcher         -- Pinned thread for Researcher
│   ├── 🧵 coder              -- Pinned thread for Coder
│   ├── 🧵 content            -- Pinned thread for Content
│   └── 🧵 assistant          -- Pinned thread for Assistant
│   └── ... (user creates more for specific tasks)
│
├── 🤝 COLLABORATION
│   ├── #team-meetings        -- @all messages, multi-employee responses
│   └── #shared-context       -- Cross-employee memory/context
│
└── ⚙️ ADMIN (optional, private)
    ├── #logs                 -- Debug logs, errors
    └── #config               -- Manage employees, settings
```

### 3.2 Slash Commands

```typescript
const commands = [
  // Employee routing
  { name: 'research', description: 'Ask the Researcher', options: [{ name: 'task', type: STRING }] },
  { name: 'code', description: 'Ask the Coder', options: [{ name: 'task', type: STRING }] },
  { name: 'content', description: 'Ask the Content Writer', options: [{ name: 'task', type: STRING }] },
  { name: 'assistant', description: 'Ask the General Assistant', options: [{ name: 'task', type: STRING }] },

  // Multi-employee
  { name: 'all', description: 'Ask all employees (team meeting)', options: [{ name: 'question', type: STRING }] },
  { name: 'status', description: 'Show all employee statuses' },

  // Task management
  { name: 'tasks', description: 'Show pending/recent tasks' },
  { name: 'cancel', description: 'Cancel a running task', options: [{ name: 'task_id', type: STRING }] },

  // Memory
  { name: 'remember', description: 'Add a memory for an employee', options: [...] },
  { name: 'forget', description: 'Remove a memory', options: [...] },

  // Admin
  { name: 'employee', description: 'Manage employees (add/remove/list)', options: [...] },
  { name: 'reset', description: 'Reset an employee session', options: [{ name: 'employee', type: STRING }] },
];
```

### 3.3 Bot Permissions Needed

| Permission | Why |
|------------|-----|
| Send Messages | Respond to users |
| Create Public Threads | Start task threads |
| Send Messages in Threads | Reply in threads |
| Manage Threads | Archive completed threads |
| Use Slash Commands | Register commands |
| Embed Links | Rich message formatting |
| Read Message History | Context for responses |
| Manage Messages | Clean up approval buttons |

---

## 4. Data Flow Diagrams

### 4.1 Simple Request Flow

```
User: /code add a dark mode toggle

Discord → Relay
           │
           ▼
    Route to Coder
           │
           ▼
    Get Coder employee record
    { project_dir: "~/employees/coder", session_id: "abc-123" }
           │
           ▼
    Spawn Claude CLI
    cwd: ~/employees/coder
    args: -p "add a dark mode toggle" --resume abc-123
           │
           ▼
    Claude responds (in coder folder context)
           │
           ▼
    Save session ID, update status
           │
           ▼
    Reply in Discord thread
```

### 4.2 Team Meeting Flow (Broadcast)

```
User: /all what should I prioritize this week?

Discord → Relay
           │
           ▼
    Route to ALL employees
           │
           ├──────────────┬──────────────┐
           ▼              ▼              ▼
      Researcher       Coder         Content
      (parallel)       (parallel)    (parallel)
           │              │              │
           ▼              ▼              ▼
    Analyzes        Reviews code    Reviews drafts
    market          backlog         queue
           │              │              │
           └──────────────┴──────────────┘
                          │
                          ▼
               Aggregate responses
                          │
                          ▼
               Post in #team-meetings
               (threaded per employee)
```

### 4.3 Action Approval Flow

```
Coder wants to: git push origin main

Relay detects action intent
           │
           ▼
    Create pending_action record
           │
           ▼
    Post to #actions:
    "⚠️ Coder wants to push to main
     [Approve] [Reject]"
           │
           ▼
    User clicks [Approve]
           │
           ▼
    Relay executes action
           │
           ▼
    Update pending_action status
           │
           ▼
    Coder continues with response
```

---

## 5. Project Structure

```
discord-employee-relay/
├── src/
│   ├── index.ts                 # Entry point, Discord client setup
│   │
│   ├── discord/
│   │   ├── client.ts            # Discord.js client config
│   │   ├── commands.ts          # Slash command definitions
│   │   ├── events/
│   │   │   ├── messageCreate.ts # Message handler
│   │   │   ├── interactionCreate.ts # Slash commands, buttons
│   │   │   └── ready.ts         # Bot ready event
│   │   └── ui/
│   │       ├── embeds.ts        # Rich embed builders
│   │       ├── buttons.ts       # Action buttons
│   │       └── status.ts        # Employee status display
│   │
│   ├── employees/
│   │   ├── registry.ts          # Employee CRUD operations
│   │   ├── router.ts            # Message routing logic
│   │   ├── session.ts           # Session management
│   │   └── types.ts             # Employee types/interfaces
│   │
│   ├── claude/
│   │   ├── client.ts            # Claude CLI wrapper
│   │   ├── prompt.ts            # Prompt building with context
│   │   └── parser.ts            # Parse Claude output (actions, memory)
│   │
│   ├── memory/
│   │   ├── index.ts             # Memory system entry
│   │   ├── semantic.ts          # Vector search
│   │   └── context.ts           # Context building
│   │
│   ├── actions/
│   │   ├── approval.ts          # Action approval system
│   │   ├── executor.ts          # Execute approved actions
│   │   └── types.ts             # Action types
│   │
│   └── db/
│       ├── supabase.ts          # Supabase client
│       ├── schema.sql           # Full database schema
│       └── migrations/          # Schema migrations
│
├── employees/                   # Employee project folders (gitignored example)
│   ├── researcher/
│   │   └── CLAUDE.md            # Researcher's context
│   ├── coder/
│   │   └── CLAUDE.md            # Coder's context (points to real project)
│   ├── content/
│   │   └── CLAUDE.md            # Content writer's context
│   └── assistant/
│       └── CLAUDE.md            # General assistant context
│
├── config/
│   ├── employees.json           # Employee definitions (optional, or use DB)
│   └── settings.json            # Bot settings
│
├── .env                         # Secrets
├── package.json
└── README.md
```

---

## 6. Environment Variables

```env
# Discord
DISCORD_BOT_TOKEN=your_bot_token
DISCORD_GUILD_ID=your_server_id          # For faster command registration
DISCORD_OWNER_ID=your_user_id            # For admin commands

# Claude
CLAUDE_PATH=claude                       # Path to Claude CLI

# Supabase
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_KEY=your_service_key    # For admin operations

# Employee Folders (optional defaults)
EMPLOYEES_DIR=~/employees                # Base directory for employee folders

# Optional
OPENAI_API_KEY=your_key                  # For embeddings (if using semantic memory)
LOG_LEVEL=info                           # debug, info, warn, error
```

---

## 7. Implementation Phases

### Phase 1: Core Infrastructure (Week 1)
- [ ] Discord bot setup with basic commands
- [ ] Supabase schema deployment
- [ ] Employee registry (CRUD)
- [ ] Basic message routing (/research, /code, etc.)
- [ ] Single employee test

### Phase 2: Multi-Employee (Week 2)
- [ ] Per-employee sessions
- [ ] Parallel employee execution
- [ ] Team meeting mode (/all)
- [ ] Employee status tracking
- [ ] Forum channel integration

### Phase 3: Memory & Context (Week 3)
- [ ] Employee-specific memory
- [ ] Semantic search per employee
- [ ] Cross-employee memory sharing
- [ ] Context building from history

### Phase 4: Actions & Approvals (Week 4)
- [ ] Action detection in Claude responses
- [ ] Approval UI (buttons)
- [ ] Action execution pipeline
- [ ] Audit logging

### Phase 5: Polish & Deploy (Week 5)
- [ ] Error handling & recovery
- [ ] Rate limiting
- [ ] Monitoring & alerts
- [ ] Documentation
- [ ] Deploy scripts (PM2, launchd)

---

## 8. Key Design Decisions

### Q: Should employees share memory?
**A:** Configurable per employee pair.
- Researcher ↔ Content: Share research findings
- Coder: Isolated (project-specific)
- All share "company memory" for general facts

### Q: What happens when an employee is "busy"?
**A:** Queue tasks or reject with status.
- Option 1: Queue and process sequentially
- Option 2: Reject with "Employee is busy, try later"
- Option 3: Spawn temporary session (no resume context)

### Q: How to handle long-running tasks?
**A:** Async with status updates.
```
🟡 Coder: Working on "refactor auth module" (started 5m ago)
         [Cancel]
```
- Bot edits message with progress
- User can cancel mid-task

### Q: What if Claude CLI isn't installed in employee folder?
**A:** Claude CLI is global, `cwd` sets context.
- Employee folders contain `CLAUDE.md` for context
- Claude reads `.claude/` from cwd for project memory
- No need for per-folder Claude installation

---

## 9. Security Considerations

| Risk | Mitigation |
|------|------------|
| Unauthorized Discord access | Verify `DISCORD_OWNER_ID`, restrict admin commands |
| Action execution | Approval system for sensitive actions |
| Credential exposure | Employee folders gitignored, secrets in Supabase |
| Rate limits | Per-user and per-employee rate limiting |
| Session hijacking | Session IDs stored securely, auto-expire |

---

## 10. Interactive Questions from Claude → Discord

**Core Concept:** When Claude Code needs human input (questions, clarifications, plan approvals), route everything to Discord instead of the terminal.

### 10.1 Question Flow

```
User: /code add user authentication
        │
        ▼
  Claude starts planning
        │
        ▼
  Claude needs clarification
        │
        ▼
  ┌─────────────────────────────────────────────┐
  │ 🤔 Coder has questions:                     │
  │                                             │
  │ 1. Which auth provider?                     │
  │    [Google] [GitHub] [Email] [Custom]       │
  │                                             │
  │ 2. Should users verify email?               │
  │    [Yes] [No]                               │
  └─────────────────────────────────────────────┘
        │
        ▼
  User clicks [GitHub] [Yes]
        │
        ▼
  Claude continues with answer
        │
        ▼
  ┌─────────────────────────────────────────────┐
  │ 📋 Coder's Plan:                            │
  │                                             │
  │ 1. Install next-auth package                │
  │ 2. Create GitHub OAuth app                  │
  │ 3. Add environment variables                │
  │ 4. Create auth callback route               │
  │ 5. Add sign-in button to navbar             │
  │                                             │
  │ [✅ Approve] [✏️ Modify] [❌ Reject]         │
  └─────────────────────────────────────────────┘
```

### 10.2 Discord UI Components

**Button Questions (Multiple Choice):**
```
┌─────────────────────────────────────────────┐
│ 🤔 Question from Coder                       │
│                                             │
│ Which database should I use?                │
│                                             │
│ [PostgreSQL] [MongoDB] [SQLite] [Skip]      │
└─────────────────────────────────────────────┘
```

**Select Menu (Many Options):**
```
┌─────────────────────────────────────────────┐
│ 🤔 Question from Coder                       │
│                                             │
│ Which features to include?                  │
│                                             │
│ ▼ Select multiple...                        │
│   ☑️ Email notifications                    │
│   ☐ SMS alerts                              │
│   ☑️ Dark mode                              │
│   ☐ Admin dashboard                         │
│                                             │
│ [Confirm]                                   │
└─────────────────────────────────────────────┘
```

**Text Input (Open-ended):**
```
┌─────────────────────────────────────────────┐
│ 🤔 Question from Coder                       │
│                                             │
│ What should the error message say?          │
│                                             │
│ ┌─────────────────────────────────────────┐ │
│ │ Enter your answer...                    │ │
│ └─────────────────────────────────────────┘ │
│                                             │
│ [Submit]                                    │
└─────────────────────────────────────────────┘
```

**Plan Approval:**
```
┌─────────────────────────────────────────────┐
│ 📋 Plan from Coder                           │
│                                             │
│ **Goal:** Add user authentication           │
│                                             │
│ **Steps:**                                  │
│ 1. Install dependencies                     │
│ 2. Create auth configuration                │
│ 3. Add login/signup pages                   │
│ 4. Create protected routes                  │
│ 5. Add logout functionality                 │
│                                             │
│ ⏱️ Estimated: ~15 minutes                   │
│                                             │
│ [✅ Approve] [✏️ Modify] [❌ Reject]         │
└─────────────────────────────────────────────┘
```

### 10.3 Database Schema

**Table: `pending_questions`**

```sql
CREATE TABLE pending_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES employees(id),
  discord_message_id TEXT,
  question_type TEXT NOT NULL,        -- 'choice' | 'multiselect' | 'text' | 'plan_approval'
  question_text TEXT NOT NULL,
  options JSONB,                      -- [{ label, value }] for choices
  context JSONB,                      -- Additional context (plan details, etc.)
  status TEXT DEFAULT 'pending',      -- 'pending' | 'answered' | 'expired'
  answer TEXT,                        -- User's answer
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '30 minutes'),
  answered_at TIMESTAMPTZ
);
```

### 10.4 Implementation: Custom MCP Tool

**Option A: Intercept Claude's AskUserQuestion**

When Claude uses `AskUserQuestion`, the relay intercepts and routes to Discord:

```typescript
// Watch Claude output for question patterns
const QUESTION_PATTERNS = [
  /Claude asks: (.+)/,
  /\? \[([^\]]+)\]/g,  // Options in brackets
];

async function parseAndRouteQuestions(output: string, employee: Employee) {
  // Parse question from Claude output
  const question = parseQuestion(output);

  if (question) {
    // Pause Claude process
    claudeProcess.pause();

    // Post to Discord
    const answer = await askViaDiscord(employee, question);

    // Resume Claude with answer
    claudeProcess.resume();
    claudeProcess.send(answer);
  }
}
```

**Option B: Custom MCP Tool (Better)**

Create a `discord_ask` MCP tool that Claude uses instead of built-in questions:

```typescript
// In MCP server config
{
  tools: [
    {
      name: "discord_ask",
      description: "Ask the user a question via Discord. Use this when you need clarification or decisions.",
      inputSchema: {
        type: "object",
        properties: {
          question: {
            type: "string",
            description: "The question to ask"
          },
          options: {
            type: "array",
            items: { type: "string" },
            description: "Optional choices for the user"
          },
          allowMultiple: {
            type: "boolean",
            description: "Allow multiple selections"
          },
          context: {
            type: "object",
            description: "Additional context (for plan approvals, etc.)"
          }
        },
        required: ["question"]
      },
      handler: async (params, context) => {
        const employee = context.employee;

        // Create pending question in DB
        const question = await db.insert('pending_questions', {
          employee_id: employee.id,
          question_type: params.options ? 'choice' : 'text',
          question_text: params.question,
          options: params.options?.map(o => ({ label: o, value: o })),
          context: params.context
        });

        // Post to Discord
        const message = await postQuestionToDiscord(employee, question);

        // Update with Discord message ID
        await db.update('pending_questions', question.id, {
          discord_message_id: message.id
        });

        // Wait for answer (with timeout)
        const answer = await waitForAnswer(question.id, {
          timeout: 30 * 60 * 1000  // 30 minutes
        });

        return { answer };
      }
    }
  ]
}
```

**MCP Configuration for Employee:**

```json
// ~/employees/coder/.claude/mcp.json
{
  "mcpServers": {
    "discord-ask": {
      "command": "node",
      "args": ["/path/to/relay/mcp/discord-ask-server.js"],
      "env": {
        "EMPLOYEE_ID": "coder",
        "RELAY_URL": "http://localhost:3000"
      }
    }
  }
}
```

### 10.5 Discord Bot: Button Handlers

```typescript
// Handle button clicks for questions
discordClient.on('interactionCreate', async (interaction) => {
  if (!interaction.isButton()) return;

  const [type, questionId, value] = interaction.customId.split(':');

  if (type === 'answer') {
    // Save answer
    await db.update('pending_questions', questionId, {
      status: 'answered',
      answer: value,
      answered_at: new Date()
    });

    // Update Discord message
    await interaction.update({
      content: `✅ You answered: **${value}**`,
      components: []  // Remove buttons
    });

    // Resume waiting Claude process
    resumeClaudeProcess(questionId, value);
  }
});
```

### 10.6 Question Types → Discord Components

| Claude Question Type | Discord Component |
|---------------------|-------------------|
| Yes/No | 2 buttons: [Yes] [No] |
| Single choice (2-4 options) | Buttons: [A] [B] [C] [D] |
| Single choice (5+ options) | Select menu (dropdown) |
| Multiple choice | Select menu with `multi: true` |
| Open text | Modal with text input |
| Plan approval | Embed + [Approve] [Modify] [Reject] |
| File path input | Modal with text input + file picker hint |
| Permission request | Embed + [Allow] [Deny] |

### 10.7 Timeout Handling

```typescript
// Auto-expire unanswered questions
async function handleQuestionTimeout(questionId: string) {
  await db.update('pending_questions', questionId, {
    status: 'expired'
  });

  // Notify user in Discord
  const question = await db.get('pending_questions', questionId);
  await discordChannel.send({
    content: `⏰ Question from ${question.employee.name} expired without answer. Task paused.`,
  });

  // Mark task as blocked
  await db.update('tasks', question.task_id, {
    status: 'blocked',
    blocked_reason: 'Waiting for user input (question expired)'
  });
}

// Background job to check expired questions
setInterval(async () => {
  const expired = await db.query(`
    SELECT * FROM pending_questions
    WHERE status = 'pending'
    AND expires_at < NOW()
  `);

  for (const question of expired) {
    await handleQuestionTimeout(question.id);
  }
}, 60000);  // Check every minute
```

### 10.8 Benefits

| Benefit | Description |
|---------|-------------|
| **Mobile access** | Answer Claude's questions from phone via Discord app |
| **No terminal needed** | Everything happens in Discord |
| **History** | All Q&A logged in Discord + database |
| **Team visibility** | Others can see questions (if in shared channel) |
| **Async workflow** | Answer when convenient, Claude waits |
| **Rich UI** | Buttons, dropdowns better than text input |

---

## 11. Main AI Manager (Auto-Answer Layer)

**Core Concept:** A "manager" AI that answers routine questions on your behalf, escalating only when necessary.

### 11.1 Hierarchical Structure

```
                    ┌─────────────────┐
                    │      YOU        │
                    │   (Human)       │
                    └────────┬────────┘
                             │ Only high-stakes decisions
                             ▼
                    ┌─────────────────┐
                    │   MAIN AI       │
                    │   (Manager)     │
                    │                 │
                    │ • Knows your    │
                    │   preferences   │
                    │ • Auto-answers  │
                    │   90% of        │
                    │   questions     │
                    │ • Escalates     │
                    │   when unsure   │
                    └────────┬────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
        ▼                    ▼                    ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│  Researcher   │   │    Coder      │   │   Content     │
│   Employee    │   │   Employee    │   │   Employee    │
└───────────────┘   └───────────────┘   └───────────────┘
```

### 11.2 Question Flow with Main AI

```
You: /code add user authentication

Coder starts working...
         │
         ▼
Coder asks: "Which auth provider? [Google] [GitHub] [Email]"
         │
         ▼
Question intercepted by Main AI
         │
         ├──► Main AI checks preferences
         │    "User prefers GitHub OAuth"
         │
         ├──► Confidence: 95%
         │
         └──► Auto-answer: "GitHub"
                  │
                  ▼
Coder continues...
         │
         ▼
Coder asks: "Should users verify email?"
         │
         ▼
Main AI checks preferences
         │
         └──► Auto-answer: "Yes, always"
                  │
                  ▼
Coder asks: "Push to main branch?"
         │
         ▼
Main AI checks rules
         │
         └──► Rule: "pushToMain = alwaysAsk"
                  │
                  ▼
         ┌─────────────────────────────────────────────┐
         │ ⚠️ Coder needs your approval:               │
         │                                             │
         │ Push to main branch?                        │
         │ Branch: feature/auth                        │
         │ Commits: 3                                  │
         │                                             │
         │ [✅ Approve] [❌ Reject]                     │
         └─────────────────────────────────────────────┘
                  │
                  ▼
         You click [✅ Approve]
                  │
                  ▼
Coder completes task
```

### 11.3 What Main AI Knows

**Database table: `user_preferences`**

```sql
CREATE TABLE user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,              -- 'coding', 'auth', 'database', 'deployment', etc.
  key TEXT NOT NULL,                   -- 'language', 'framework', 'provider'
  value TEXT NOT NULL,                 -- 'typescript', 'nextjs', 'github'
  confidence INT DEFAULT 100,          -- How confident (0-100)
  source TEXT DEFAULT 'explicit',      -- 'explicit' | 'learned' | 'default'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(category, key)
);
```

**Default Preferences:**

```typescript
const defaultPreferences = {
  // Coding
  coding: {
    language: 'TypeScript',
    framework: 'Next.js',
    styling: 'Tailwind CSS',
    testing: 'always',           // Always write tests
    comments: 'minimal',         // Only complex logic
    linting: 'strict',
  },

  // Authentication
  auth: {
    provider: 'GitHub',          // Preferred OAuth
    emailVerification: 'always',
    passwordless: true,
    sessionStrategy: 'jwt',
  },

  // Database
  database: {
    default: 'PostgreSQL',
    orm: 'Prisma',
    migrations: 'automatic',
  },

  // Deployment
  deployment: {
    platform: 'Vercel',
    autoDeployStaging: true,
    autoDeployProduction: false,
  },

  // Communication
  communication: {
    style: 'brief',              // brief | detailed
    tone: 'casual',              // casual | formal
    showCode: true,              // Show code, don't just explain
  },

  // Risk Tolerance
  risk: {
    level: 'low',                // low | medium | high
    confirmDestructive: true,
    confirmPayments: true,
    confirmPublic: true,
  },
};
```

### 11.4 Decision Rules

**Database table: `decision_rules`**

```sql
CREATE TABLE decision_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_type TEXT NOT NULL,            -- 'auto_approve' | 'always_ask' | 'learn'
  trigger_pattern TEXT NOT NULL,      -- Regex or keyword pattern
  action TEXT NOT NULL,               -- 'auto_answer' | 'escalate' | 'learn'
  default_answer TEXT,                -- For auto_answer
  category TEXT,                      -- Maps to preference category
  priority INT DEFAULT 50,            -- Higher = checked first
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Default Rules:**

```typescript
const decisionRules = [
  // AUTO-APPROVE (Main AI answers automatically)
  { type: 'auto_approve', pattern: '(tabs|spaces)', action: 'auto_answer', answer: 'tabs', priority: 90 },
  { type: 'auto_approve', pattern: '(TypeScript|JavaScript)', action: 'auto_answer', answer: 'TypeScript', priority: 90 },
  { type: 'auto_approve', pattern: 'add.*test', action: 'auto_answer', answer: 'yes', priority: 80 },
  { type: 'auto_approve', pattern: 'error.*handling', action: 'auto_answer', answer: 'yes', priority: 80 },

  // ALWAYS ASK (Escalate to human)
  { type: 'always_ask', pattern: 'delete.*(database|table|all)', action: 'escalate', priority: 100 },
  { type: 'always_ask', pattern: 'push.*(main|master|production)', action: 'escalate', priority: 100 },
  { type: 'always_ask', pattern: 'send.*(email|message|notification)', action: 'escalate', priority: 95 },
  { type: 'always_ask', pattern: '(pay|purchase|buy|upgrade)', action: 'escalate', priority: 100 },
  { type: 'always_ask', pattern: 'delete.*file', action: 'escalate', priority: 90 },
  { type: 'always_ask', pattern: 'drop.*table', action: 'escalate', priority: 100 },
  { type: 'always_ask', pattern: 'production', action: 'escalate', priority: 85 },

  // LEARN (Record answer for future)
  { type: 'learn', pattern: 'which.*framework', action: 'learn', category: 'coding', priority: 50 },
  { type: 'learn', pattern: 'what.*style', action: 'learn', category: 'communication', priority: 50 },
];
```

### 11.5 Main AI Decision Engine

```typescript
class MainAIManager {
  private preferences: Map<string, string>;
  private rules: DecisionRule[];

  async processQuestion(question: EmployeeQuestion): Promise<Decision> {
    // Step 1: Check always_ask rules (highest priority)
    const escalateRule = this.rules.find(r =>
      r.type === 'always_ask' && this.matchesPattern(question.text, r.pattern)
    );
    if (escalateRule) {
      return { action: 'escalate', reason: 'Rule: always_ask' };
    }

    // Step 2: Check auto_approve rules
    const autoRule = this.rules.find(r =>
      r.type === 'auto_approve' && this.matchesPattern(question.text, r.pattern)
    );
    if (autoRule) {
      return { action: 'auto_answer', answer: autoRule.answer, confidence: 95 };
    }

    // Step 3: Check preferences
    const categoryMatch = this.matchCategory(question.text);
    if (categoryMatch) {
      const preference = this.preferences.get(`${categoryMatch.category}:${categoryMatch.key}`);
      if (preference) {
        return { action: 'auto_answer', answer: preference, confidence: 90 };
      }
    }

    // Step 4: Check past decisions (learned behavior)
    const pastDecision = await this.findPastDecision(question);
    if (pastDecision && pastDecision.count >= 3) {
      return {
        action: 'auto_answer',
        answer: pastDecision.answer,
        confidence: 70 + (pastDecision.count * 5)
      };
    }

    // Step 5: Low confidence - escalate to human
    return { action: 'escalate', reason: 'No matching preference or rule' };
  }

  private matchCategory(text: string): { category: string; key: string } | null {
    const patterns = [
      { pattern: /(typescript|javascript|python|rust)/i, category: 'coding', key: 'language' },
      { pattern: /(react|vue|angular|next|svelte)/i, category: 'coding', key: 'framework' },
      { pattern: /(tailwind|css|styled|scss)/i, category: 'coding', key: 'styling' },
      { pattern: /(postgres|mysql|mongo|sqlite)/i, category: 'database', key: 'default' },
      { pattern: /(vercel|netlify|aws|docker)/i, category: 'deployment', key: 'platform' },
    ];

    for (const p of patterns) {
      const match = text.match(p.pattern);
      if (match) {
        return { category: p.category, key: p.key };
      }
    }
    return null;
  }

  private async findPastDecision(question: EmployeeQuestion): Promise<PastDecision | null> {
    // Query past decisions from database
    const similar = await db.query(`
      SELECT answer, COUNT(*) as count
      FROM decision_history
      WHERE question_embedding <-> $1 < 0.2
      GROUP BY answer
      ORDER BY count DESC
      LIMIT 1
    `, [question.embedding]);

    return similar[0] || null;
  }
}
```

### 11.6 Decision Flow with Confidence

```typescript
interface Decision {
  action: 'auto_answer' | 'escalate' | 'learn';
  answer?: string;
  confidence?: number;       // 0-100
  reason?: string;
}

async function handleEmployeeQuestion(question: EmployeeQuestion): Promise<string> {
  const mainAI = new MainAIManager();
  const decision = await mainAI.processQuestion(question);

  switch (decision.action) {
    case 'auto_answer':
      // Log the decision
      await logDecision(question, decision);

      // Notify in #logs channel
      await discordLogChannel.send({
        embeds: [{
          title: `🤖 Auto-decision by Main AI`,
          fields: [
            { name: 'Employee', value: question.employee.name, inline: true },
            { name: 'Question', value: question.text },
            { name: 'Answer', value: decision.answer },
            { name: 'Confidence', value: `${decision.confidence}%` },
          ],
          color: 0x00ff00,  // Green
        }]
      });

      return decision.answer;

    case 'escalate':
      // Post to user in Discord
      const message = await postQuestionToDiscord(question);

      // Wait for answer
      const answer = await waitForAnswer(message.id);

      // Learn from this decision
      await learnFromDecision(question, answer);

      return answer;

    case 'learn':
      // Ask user and record for future
      const userAnswer = await postAndWait(question);
      await recordPreference(question, userAnswer);
      return userAnswer;
  }
}
```

### 11.7 Preference File (User-Editable)

**File: `config/preferences.md`**

```markdown
# My Preferences
> Main AI reads this file to make decisions on your behalf.

## Coding Style
- **Language:** TypeScript (always)
- **Framework:** Next.js for web, React Native for mobile
- **Styling:** Tailwind CSS
- **Testing:** Always write tests, prefer integration tests
- **Comments:** Minimal - only for complex logic

## Authentication
- **Provider:** GitHub OAuth (preferred), Google (backup)
- **Email verification:** Always required
- **Passwordless:** Yes, when possible

## Database
- **Default:** PostgreSQL via Supabase
- **ORM:** Prisma
- **Migrations:** Automatic in dev, manual in production

## Deployment
- **Platform:** Vercel
- **Auto-deploy:** Yes for staging, NO for production

## Communication
- **Style:** Brief, show code
- **Tone:** Casual but professional

## Risk & Safety
- **Level:** Low - always confirm destructive actions
- **Always ask me before:**
  - Pushing to main/production
  - Deleting files or databases
  - Sending emails/messages
  - Making payments
  - Exposing anything publicly

## Time
- **Timezone:** America/New_York
- **Work hours:** 9am - 6pm weekdays
- **Don't disturb:** Before 8am, after 9pm, weekends
```

### 11.8 Learning System

**Main AI learns from:**

1. **Explicit answers** — When you answer a question in Discord
2. **Pattern recognition** — "You chose TypeScript 10 times, I'll assume you prefer it"
3. **Feedback** — When you correct an auto-decision

```typescript
async function learnFromDecision(question: EmployeeQuestion, answer: string) {
  // Record in decision history
  await db.insert('decision_history', {
    question_text: question.text,
    question_embedding: question.embedding,
    answer: answer,
    employee_id: question.employee.id,
    source: 'human',
    created_at: new Date()
  });

  // Check if this is a pattern (same answer 3+ times)
  const similar = await db.query(`
    SELECT answer, COUNT(*) as count
    FROM decision_history
    WHERE question_text ILIKE $1
    GROUP BY answer
    HAVING COUNT(*) >= 3
  `, [`%${question.keywords.join('%')}%`]);

  if (similar.length > 0) {
    // Create or update preference
    await db.upsert('user_preferences', {
      category: question.category,
      key: question.key,
      value: similar[0].answer,
      source: 'learned',
      confidence: Math.min(50 + (similar[0].count * 10), 95)
    });

    // Notify user
    await discordLogChannel.send({
      content: `📚 Learned preference: **${question.category}.${question.key}** = "${similar[0].answer}" (from ${similar[0].count} decisions)`
    });
  }
}
```

### 11.9 Decision Log Dashboard

Main AI logs all decisions to a Discord channel for transparency:

```
📋 Decision Log (last 24h)

🤖 Coder: "Use TypeScript or JavaScript?" → TypeScript (95% confidence, from preference)
🤖 Coder: "Which CSS framework?" → Tailwind (90% confidence, from preference)
🤖 Coder: "Add error handling?" → Yes (80% confidence, from rule)
⚠️ Coder: "Push to main?" → ESCALATED (rule: always_ask)
🤖 Content: "Tone for blog post?" → Professional (85% confidence, from preference)
🤖 Researcher: "Include pricing data?" → Yes (70% confidence, learned)
```

### 11.10 Override & Correction

Users can always override Main AI decisions:

```
/override last          → Undo last auto-decision, answer yourself
/preference set auth.provider google  → Change a preference
/preference learn off   → Stop auto-learning
/rules add always_ask "deploy*"  → Add new rule
```

### 11.11 Benefits

| Benefit | Description |
|---------|-------------|
| **Speed** | Employees don't wait for routine answers |
| **Consistency** | Decisions match your style every time |
| **Control** | You set boundaries, Main AI respects them |
| **Transparency** | Full log of all auto-decisions |
| **Learning** | Gets smarter over time |
| **Override** | Change any decision, anytime |
| **Time savings** | 90% of questions answered automatically |

### 11.12 Implementation Complexity

| Component | Effort |
|-----------|--------|
| Main AI manager class | Medium (~100 lines) |
| Preference system | Small (~50 lines) |
| Decision rules engine | Medium (~80 lines) |
| Learning system | Medium (~70 lines) |
| Discord logging | Small (~30 lines) |
| Override commands | Small (~40 lines) |

**Total: ~370 lines of additional code**

---

## 12. Future Enhancements

This architecture transforms your AI assistant from a single chatbot into a **team of specialized employees**, each:
- Working in their own project folder
- Maintaining their own memory and sessions
- Accessible via Discord's rich UI (threads, commands, buttons)
- Collaborating when needed (team meetings)
- Asking for approval on sensitive actions

The Discord relay becomes an **orchestration layer** that routes messages, manages sessions, and coordinates between multiple Claude instances.
