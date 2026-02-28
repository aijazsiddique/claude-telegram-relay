# Employee Core Agent - Complete

## Files Created

### Employee Management (`src/employees/`)

1. **registry.ts** - Employee CRUD operations
   - `initializeEmployees()` - Seeds 4 default employees (Researcher, Coder, Content, Assistant)
   - `getEmployee(slug)` - Fetch single employee by slug
   - `getAllEmployees()` - Fetch all employees ordered by name
   - `updateEmployee(id, updates)` - Update employee fields with auto-timestamp
   - `createTask(employeeId, discordMessageId, input)` - Create new task record
   - `updateTask(taskId, status, output?)` - Update task status and optionally output

2. **router.ts** - Message routing logic
   - `routeMessage(message)` - Main routing function with priority system:
     - Priority 1: Slash commands (deferred to interactionCreate)
     - Priority 2: @mentions (`@researcher`, `@coder`, `@content`, `@assistant`, `@all`)
     - Priority 3: Forum thread ownership (matches thread name to employee)
     - Priority 4: Prefix commands in #quick-commands (`!research`, `!code`, `!content`, `!assist`)
     - Fallback: General Assistant
   - Helper functions: `buildContext()`, `extractMentions()`, `routeByMention()`, `routeByThreadOwner()`, `routeByPrefix()`

3. **session.ts** - Claude session management
   - `getActiveSession(employeeId)` - Get current active session for employee
   - `createSession(employeeId, claudeSessionId?)` - Create new session record
   - `updateSessionActivity(sessionId)` - Update last_activity timestamp
   - `endSession(sessionId)` - Mark session as ended
   - `expireOldSessions(maxAgeMs)` - Auto-expire sessions older than 24h (default)

### Claude CLI Integration (`src/claude/`)

4. **client.ts** - Claude CLI wrapper
   - `callEmployee(employee, prompt, options?)` - Main entry point
     - Marks employee as "working"
     - Gets or creates session for conversation continuity
     - Builds args with `--resume` for existing sessions
     - Spawns Claude in employee's project directory
     - Extracts session ID from output
     - Parses output for actions/questions
     - Marks employee as "idle" on completion
   - `runClaude(args, cwd)` - Internal spawn wrapper with promise interface

5. **prompt.ts** - Prompt builder
   - `buildPrompt(employee, userPrompt, options?)` - Constructs system prompt
     - Includes employee name, role, and skills
     - Appends user prompt
     - Handles image attachments

6. **parser.ts** - Output parser
   - `parseOutput(output)` - Extracts actions and questions from Claude output
   - Detects risky actions: git push to main, file deletion, sending messages, dropping tables
   - Detects questions for user feedback

## Dependencies

- Uses `../db/supabase` for database operations
- Uses `./types` for TypeScript interfaces (Employee, Session, Task, RouteResult, RoutingContext)
- Uses `discord.js` for Message type in router

## Default Employees

| Name | Slug | Skills |
|------|------|--------|
| Researcher | researcher | research, analysis, summarization |
| Coder | coder | coding, debugging, testing, architecture |
| Content | content | writing, editing, storytelling, seo |
| Assistant | assistant | organization, communication, scheduling |

## Next Steps

- Discord bot gateway needs to import `routeMessage()` from router
- Action approval flow needs to consume `DetectedAction` from parser
- Employee directories need to be created at `EMPLOYEES_DIR/{slug}`
