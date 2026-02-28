import { Message } from 'discord.js';
import { getEmployee, getAllEmployees } from './registry';
import { RouteResult, RoutingContext, Employee } from './types';

export async function routeMessage(message: Message): Promise<RouteResult> {
  const context = buildContext(message);

  // Priority 1: Slash commands (handled in interactionCreate)
  // Priority 2: @mentions
  const mentions = extractMentions(message.content);
  if (mentions.length > 0) {
    return routeByMention(message, mentions, context);
  }

  // Priority 3: Forum thread ownership
  if (message.channel.isThread()) {
    return routeByThreadOwner(message, context);
  }

  // Priority 4: Prefix in #quick-commands
  if (context.channelName === 'quick-commands') {
    return routeByPrefix(message, context);
  }

  // Fallback: General assistant
  const assistant = await getEmployee('assistant');
  return {
    employee: assistant,
    prompt: message.content,
    context
  };
}

function buildContext(message: Message): RoutingContext {
  return {
    channelId: message.channelId,
    channelName: 'name' in message.channel ? message.channel.name : undefined,
    threadId: message.channel.isThread() ? message.channelId : undefined,
    userId: message.author.id,
    isCommand: false,
    mentions: extractMentions(message.content)
  };
}

function extractMentions(content: string): string[] {
  const mentionPattern = /@(researcher|coder|content|assistant)/gi;
  const matches = content.match(mentionPattern);
  return matches ? matches.map(m => m.slice(1).toLowerCase()) : [];
}

async function routeByMention(message: Message, mentions: string[], context: RoutingContext): Promise<RouteResult> {
  if (mentions.includes('all')) {
    const employees = await getAllEmployees();
    return {
      employee: employees,
      prompt: message.content.replace(/@\w+/g, '').trim(),
      context
    };
  }

  const firstMention = mentions[0];
  const employee = await getEmployee(firstMention);
  return {
    employee,
    prompt: message.content.replace(/@\w+/g, '').trim(),
    context
  };
}

async function routeByThreadOwner(message: Message, context: RoutingContext): Promise<RouteResult> {
  // Check thread name or metadata for employee assignment
  const threadName = message.channel.isThread() ? message.channel.name : '';

  const slugMap: Record<string, string> = {
    'researcher': 'researcher',
    'research': 'researcher',
    'coder': 'coder',
    'code': 'coder',
    'developer': 'coder',
    'content': 'content',
    'writer': 'content',
    'assistant': 'assistant'
  };

  for (const [keyword, slug] of Object.entries(slugMap)) {
    if (threadName.toLowerCase().includes(keyword)) {
      const employee = await getEmployee(slug);
      return { employee, prompt: message.content, context };
    }
  }

  // Default to assistant for unknown threads
  const assistant = await getEmployee('assistant');
  return { employee: assistant, prompt: message.content, context };
}

async function routeByPrefix(message: Message, context: RoutingContext): Promise<RouteResult> {
  const prefixMap: Record<string, string> = {
    '!research': 'researcher',
    '!code': 'coder',
    '!content': 'content',
    '!assist': 'assistant'
  };

  for (const [prefix, slug] of Object.entries(prefixMap)) {
    if (message.content.startsWith(prefix)) {
      const employee = await getEmployee(slug);
      return {
        employee,
        prompt: message.content.slice(prefix.length).trim(),
        context
      };
    }
  }

  // Default to assistant
  const assistant = await getEmployee('assistant');
  return { employee: assistant, prompt: message.content, context };
}
