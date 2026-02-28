import { EmbedBuilder } from 'discord.js';
import { Employee, Task, PendingAction, PendingQuestion } from '../../employees/types';

export function createEmployeeEmbed(employee: Employee): EmbedBuilder {
  const statusColor = employee.status === 'working' ? 0xffff00 : 0x00ff00;

  return new EmbedBuilder()
    .setTitle(`${employee.name}`)
    .setDescription(employee.role_description || 'Team member')
    .addFields(
      { name: 'Status', value: getStatusDisplay(employee.status), inline: true },
      { name: 'Slug', value: employee.slug, inline: true },
      { name: 'Current Task', value: employee.current_task || 'No active task', inline: false }
    )
    .setColor(statusColor)
    .setTimestamp(new Date(employee.updated_at));
}

export function createActionEmbed(action: PendingAction): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle('Action Required')
    .setDescription(`Employee wants to perform: **${action.action_type}**`)
    .addFields(
      { name: 'Action Type', value: action.action_type, inline: true },
      { name: 'Status', value: action.status, inline: true },
      {
        name: 'Details',
        value: formatActionData(action.action_data),
        inline: false
      }
    )
    .setColor(0xff9900)
    .setTimestamp(new Date(action.created_at));
}

export function createQuestionEmbed(question: PendingQuestion): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle('Question from Employee')
    .setDescription(question.question_text)
    .addFields(
      { name: 'Type', value: question.question_type, inline: true },
      { name: 'Status', value: question.status, inline: true }
    )
    .setColor(0x0099ff)
    .setTimestamp(new Date(question.created_at));

  if (question.options && question.options.length > 0) {
    embed.addFields({
      name: 'Options',
      value: question.options.map((opt, i) => `${i + 1}. ${opt.label}`).join('\n'),
      inline: false
    });
  }

  return embed;
}

export function createTaskEmbed(task: Task): EmbedBuilder {
  const statusColor = getTaskStatusColor(task.status);

  return new EmbedBuilder()
    .setTitle(`Task: ${task.id.slice(0, 8)}`)
    .addFields(
      { name: 'Status', value: task.status, inline: true },
      { name: 'Created', value: new Date(task.created_at).toLocaleString(), inline: true },
      { name: 'Input', value: task.input.slice(0, 200) + (task.input.length > 200 ? '...' : ''), inline: false }
    )
    .setColor(statusColor)
    .setTimestamp(new Date(task.created_at));
}

export function createErrorEmbed(title: string, description: string): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(`Error: ${title}`)
    .setDescription(description)
    .setColor(0xff0000)
    .setTimestamp();
}

export function createSuccessEmbed(title: string, description: string): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(title)
    .setDescription(description)
    .setColor(0x00ff00)
    .setTimestamp();
}

function getStatusDisplay(status: string): string {
  const displayMap: Record<string, string> = {
    idle: '🟢 Idle',
    working: '🟡 Working',
    waiting_approval: '🔵 Waiting for Approval',
    error: '🔴 Error'
  };
  return displayMap[status] || status;
}

function formatActionData(data: Record<string, unknown>): string {
  try {
    const formatted = JSON.stringify(data, null, 2);
    if (formatted.length > 1000) {
      return formatted.slice(0, 1000) + '\n... (truncated)';
    }
    return formatted;
  } catch {
    return 'Unable to format action data';
  }
}

function getTaskStatusColor(status: string): number {
  const colorMap: Record<string, number> = {
    pending: 0x808080,
    in_progress: 0xffff00,
    completed: 0x00ff00,
    failed: 0xff0000,
    blocked: 0xff9900
  };
  return colorMap[status] || 0x5865f2;
}
