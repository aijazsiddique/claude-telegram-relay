# Discord AI Employees

A multi-agent system where specialized Claude instances work as "employees" in Discord.

**Also supports Telegram** as a single-assistant relay (see below).

**Created by [Goda Go](https://youtube.com/@GodaGo)** | [AI Productivity Hub Community](https://skool.com/autonomee)

```
Discord Server
     │
     ├── /research ──▶ Researcher (Claude instance #1)
     ├── /code     ──▶ Coder (Claude instance #2)
     ├── /content  ──▶ Content Writer (Claude instance #3)
     ├── /assistant──▶ Assistant (Claude instance #4)
     └── /all      ──▶ Team Meeting (all employees respond)
                              │
                        Supabase (memory + decisions)
```

## What You Get

### Discord Mode (Multi-Agent)

- **4 Specialized Employees**: Researcher, Coder, Content Writer, Assistant
- **Team Meetings**: Ask all employees with `/all` command
- **Persistent Memory**: Each employee remembers past conversations
- **Action Approval**: Dangerous actions require human approval via Discord buttons
- **Auto-Decisions**: Main AI learns your preferences and auto-answers routine questions

### Telegram Mode (Single Assistant)

- **Relay**: Send messages on Telegram, get Claude responses back
- **Memory**: Semantic search over conversation history, persistent facts and goals via Supabase
- **Proactive**: Smart check-ins that know when to reach out (and when not to)
- **Briefings**: Daily morning summary with goals and schedule
- **Voice**: Transcribe voice messages (Groq cloud or local Whisper — your choice)
- **Always On**: Runs in the background, starts on boot, restarts on crash
- **Guided Setup**: Claude Code reads CLAUDE.md and walks you through everything

## Quick Start

### Prerequisites

- **[Bun](https://bun.sh)** runtime (`curl -fsSL https://bun.sh/install | bash`)
- **[Claude Code](https://claude.ai/claude-code)** CLI installed and authenticated
- A **Discord** account (for multi-agent mode) or **Telegram** account (for single-assistant mode)

### Discord Setup (Multi-Agent)

1. **Clone and install:**
   ```bash
   git clone https://github.com/godagoo/claude-telegram-relay.git
   cd claude-telegram-relay
   bun install
   cp .env.example .env
   ```

2. **Set up Discord bot:**
   - Go to [Discord Developer Portal](https://discord.com/developers/applications)
   - Create a new application and bot
   - Copy the bot token and client ID to `.env`
   - Enable **Message Content Intent** in the bot settings
   - Invite the bot to your server with `bot` and `applications.commands` scopes

3. **Set up Supabase:**
   - Create a project at [supabase.com](https://supabase.com)
   - Run the schema in `src/db/schema.sql`
   - Copy URL and keys to `.env`

4. **Start the bot:**
   ```bash
   bun run start
   ```

### Telegram Setup (Single Assistant)

See `CLAUDE.md` for guided setup or run:

```bash
bun run start:telegram
```

## Commands

### Discord Bot Commands

| Command | Description |
|---------|-------------|
| `/research [task]` | Ask the Researcher |
| `/code [task]` | Ask the Coder |
| `/content [task]` | Ask the Content Writer |
| `/assistant [task]` | Ask the Assistant |
| `/all [question]` | Ask all employees (team meeting) |
| `/status` | Show employee statuses |
| `/tasks` | Show recent tasks |

### CLI Commands

```bash
# Run
bun run start              # Start Discord bot
bun run dev                # Start Discord with auto-reload
bun run start:telegram     # Start Telegram relay

# Setup & Testing
bun run setup              # Install dependencies, create .env
bun run test:discord       # Test Discord connection
bun run test:supabase      # Test Supabase connection
bun run test:telegram      # Test Telegram connection
bun run setup:verify       # Full health check

# Always-On Services
bun run setup:launchd      # Configure launchd (macOS)
bun run setup:services     # Configure PM2 (Windows/Linux)

# Use --service flag for specific services:
# bun run setup:launchd -- --service relay
# bun run setup:launchd -- --service all    (relay + checkin + briefing)
```

## Project Structure

```
CLAUDE.md                    # Guided setup (Claude Code reads this)
src/
  index.ts                   # Discord bot entry point
  relay.ts                   # Telegram relay daemon
  transcribe.ts              # Voice transcription (Groq / whisper.cpp)
  memory.ts                  # Persistent memory (facts, goals, semantic search)

  discord/
    client.ts                # Discord.js client setup
    commands.ts              # Slash command definitions
    events/
      ready.ts               # Bot ready handler
      interactionCreate.ts   # Slash command handler
      messageCreate.ts       # Message handler
    ui/
      embeds.ts              # Discord embed builders
      buttons.ts             # Action approval buttons
      status.ts              # Status display components

  employees/
    types.ts                 # Employee type definitions
    registry.ts              # Employee CRUD operations
    router.ts                # Route messages to correct employee
    session.ts               # Session management

  claude/
    client.ts                # Claude Code CLI wrapper
    prompt.ts                # Prompt building utilities
    parser.ts                # Response parsing

  memory/
    index.ts                 # Memory system exports
    context.ts               # Context gathering
    semantic.ts              # Semantic search

  manager/
    index.ts                 # Main AI manager
    preferences.ts           # User preferences
    decisions.ts             # Decision engine
    learning.ts              # Learning system

  actions/
    types.ts                 # Action type definitions
    approval.ts              # Approval flow
    executor.ts              # Action execution

  db/
    supabase.ts              # Supabase client
    schema.sql               # Database schema

employees/
  researcher/CLAUDE.md       # Researcher context
  coder/CLAUDE.md            # Coder context
  content/CLAUDE.md          # Content writer context
  assistant/CLAUDE.md        # Assistant context

examples/
  smart-checkin.ts           # Proactive check-ins
  morning-briefing.ts        # Daily briefing
  memory.ts                  # Memory persistence patterns

config/
  profile.example.md         # Personalization template

supabase/
  functions/
    embed/index.ts           # Auto-embedding Edge Function
    search/index.ts          # Semantic search Edge Function

setup/
  install.ts                 # Prerequisites checker
  test-telegram.ts           # Telegram connectivity test
  test-supabase.ts           # Supabase connectivity test
  test-voice.ts              # Voice transcription test
  configure-launchd.ts       # macOS service setup
  configure-services.ts      # Windows/Linux service setup
  verify.ts                  # Full health check

daemon/
  launchagent.plist          # macOS daemon template
  claude-relay.service       # Linux systemd template
  README-WINDOWS.md          # Windows options
```

## Employees

| Name | Role | Skills |
|------|------|--------|
| **Researcher** | Market research, competitor analysis, data gathering | Research, analysis, summarization |
| **Coder** | Writing code, debugging, refactoring, technical implementation | Coding, debugging, testing, architecture |
| **Content** | Blog posts, social media, newsletters, documentation | Writing, editing, storytelling, SEO |
| **Assistant** | General tasks, scheduling, reminders, coordination | Organization, communication, scheduling |

## How It Works

### Discord Mode

1. **Slash Commands**: User types `/research analyze the AI market`
2. **Router**: Routes to the Researcher employee
3. **Session**: Creates or resumes a session for context
4. **Claude Code**: Spawns Claude with the employee's CLAUDE.md context
5. **Response**: Streams the response back to Discord
6. **Memory**: Stores the conversation in Supabase

### Telegram Mode
1. **Listen** for Telegram messages (via grammY)
2. **Spawn** Claude Code CLI with context (your profile, memory, time)
3. **Send** the response back on Telegram

Claude Code gives you full power: tools, MCP servers, web search, file access. Not just a model — an AI with hands.

Your bot remembers between sessions via Supabase. Every message gets an embedding (via OpenAI, stored in Supabase) so the bot can semantically search past conversations for relevant context. It also tracks facts and goals — Claude detects when you mention something worth remembering and stores it automatically.

## Environment Variables

See `.env.example` for all options. The essentials:

```bash
# Discord (required for multi-agent mode)
DISCORD_BOT_TOKEN=      # From Discord Developer Portal
DISCORD_CLIENT_ID=      # From Discord Developer Portal
DISCORD_GUILD_ID=       # Your Discord server ID
DISCORD_OWNER_ID=       # Your Discord user ID
DISCORD_ACTIONS_CHANNEL_ID=  # Channel for action approvals

# Telegram (required for single-assistant mode)
TELEGRAM_BOT_TOKEN=     # From @BotFather
TELEGRAM_USER_ID=       # From @userinfobot

# Supabase (required for both modes)
SUPABASE_URL=           # From Supabase dashboard
SUPABASE_ANON_KEY=      # From Supabase dashboard
SUPABASE_SERVICE_KEY=   # From Supabase dashboard (service role)

# Employee Folders
EMPLOYEES_DIR=          # Path to employee directories (default: ./employees)

# Claude
CLAUDE_PATH=            # Path to Claude CLI (default: claude)

# Optional — Voice
VOICE_PROVIDER=         # "groq" or "local"
GROQ_API_KEY=           # For Groq (free at console.groq.com)

# Note: OpenAI key for embeddings is stored in Supabase
# (Edge Function secrets), not in this .env file.
```

## What's Next

This relay is step one. It works standalone, forever. But it's also the foundation for something much bigger.

200+ builders are running the full version right now — their AI calls them when something is urgent, runs board meetings with six specialized agents, sends emails with approval buttons, and never goes offline.

The key: it's not just about features. It's about **mastering Claude Code** — CLAUDE.md files, MCP servers, hooks, skills. That's what turns a chatbot into real AI infrastructure. The community and course teach you that.

**[Read the full story → WHATS-NEXT.md](WHATS-NEXT.md)**

**Free course (6 lessons):** [autonomee.ai/telegram-bot-course](https://autonomee.ai/telegram-bot-course)
**Subscribe on YouTube:** [youtube.com/@GodaGo](https://youtube.com/@GodaGo)
**Join the community:** [skool.com/autonomee](https://skool.com/autonomee)

## License

MIT — Take it, customize it, make it yours.

---

Built by [Goda Go](https://youtube.com/@GodaGo)
