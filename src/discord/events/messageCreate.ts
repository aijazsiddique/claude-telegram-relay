import { Message } from 'discord.js';
import { RouteResult } from '../../employees/types';
import { routeMessage } from '../../employees/router';
import { callEmployee } from '../../claude/client';
import { createTask, updateTask, getEmployee } from '../../employees/registry';
import { supabase } from '../../db/supabase';

export function setupMessageHandler() {
  client.on('messageCreate', handleMessageCreate);
}

// Import client from parent module
import { client } from '../client';

export async function handleMessageCreate(message: Message) {
  // Ignore bot messages
  if (message.author.bot) return;

  // Ignore messages without guild (DMs)
  if (!message.guild) return;

  try {
    const route = await routeMessage(message);

    if (Array.isArray(route.employee)) {
      // Broadcast to multiple employees (team meeting)
      await handleTeamMessage(message, route);
    } else {
      // Single employee
      await handleSingleEmployeeMessage(message, route);
    }
  } catch (error) {
    console.error('Message handling error:', error);
    await message.reply('An error occurred processing your request. Please try again.');
  }
}

async function handleSingleEmployeeMessage(message: Message, route: RouteResult) {
  const employee = route.employee as Awaited<ReturnType<typeof getEmployee>>;

  if (!employee) {
    await message.reply('Could not find the specified employee. Use `/status` to see available employees.');
    return;
  }

  // Send typing indicator
  await message.channel.sendTyping();

  // Create task record
  const task = await createTask(employee.id, message.id, route.prompt);

  try {
    // Call the employee
    const response = await callEmployee(employee, route.prompt);

    // Update task as completed
    await updateTask(task.id, 'completed', response);

    // Send response (handle Discord's 2000 char limit)
    await sendLongReply(message, response);
  } catch (error) {
    console.error(`Error calling employee ${employee.slug}:`, error);
    await updateTask(task.id, 'failed', String(error));
    await message.reply(`The ${employee.name} encountered an error. Please try again or use a different employee.`);
  }
}

async function handleTeamMessage(message: Message, route: RouteResult) {
  const employees = route.employee as Array<Awaited<ReturnType<typeof getEmployee>>>;

  if (!employees || employees.length === 0) {
    await message.reply('No employees available for team response.');
    return;
  }

  await message.channel.sendTyping();

  // Call all employees in parallel
  const results = await Promise.allSettled(
    employees.map(async (emp) => {
      if (!emp) return { name: 'Unknown', response: null };
      const response = await callEmployee(emp, route.prompt);
      return { name: emp.name, response };
    })
  );

  // Format responses
  const responses: string[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled' && result.value.response) {
      responses.push(`**${result.value.name}:**\n${result.value.response}`);
    } else if (result.status === 'rejected') {
      console.error('Team member failed:', result.reason);
    }
  }

  if (responses.length === 0) {
    await message.reply('All team members failed to respond. Please try again.');
    return;
  }

  await sendLongReply(message, responses.join('\n\n---\n\n'));
}

async function sendLongReply(message: Message, content: string) {
  const maxLength = 2000;

  if (content.length <= maxLength) {
    await message.reply(content);
    return;
  }

  // Split long messages into chunks
  const chunks = splitMessage(content, maxLength);

  // First chunk as reply, rest as follow-up messages
  await message.reply(chunks[0]);

  for (let i = 1; i < chunks.length; i++) {
    await message.channel.send(chunks[i]);
  }
}

function splitMessage(content: string, maxLength: number): string[] {
  const chunks: string[] = [];

  while (content.length > 0) {
    if (content.length <= maxLength) {
      chunks.push(content);
      break;
    }

    // Try to find a good break point (newline or space)
    let breakPoint = content.lastIndexOf('\n', maxLength);
    if (breakPoint < maxLength * 0.5) {
      breakPoint = content.lastIndexOf(' ', maxLength);
    }
    if (breakPoint < maxLength * 0.5) {
      breakPoint = maxLength;
    }

    chunks.push(content.slice(0, breakPoint));
    content = content.slice(breakPoint).trim();
  }

  return chunks;
}
