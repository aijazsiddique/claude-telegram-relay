import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { Employee } from '../../employees/types';

export function createStatusEmbed(employees: Employee[]): EmbedBuilder {
  const fields = employees.map(emp => ({
    name: emp.name,
    value: `${getStatusEmoji(emp.status)} ${emp.status}\n${emp.current_task || 'No current task'}`,
    inline: true
  }));

  return new EmbedBuilder()
    .setTitle('Team Status')
    .setDescription(`${employees.length} employees ready to work`)
    .addFields(fields)
    .setColor(0x5865f2)
    .setTimestamp();
}

export function createDetailedStatusEmbed(employees: Employee[]): EmbedBuilder[] {
  const embeds: EmbedBuilder[] = [];

  // Main summary embed
  const summaryFields = employees.map(emp => ({
    name: emp.name,
    value: `${getStatusEmoji(emp.status)} ${emp.status}`,
    inline: true
  }));

  embeds.push(
    new EmbedBuilder()
      .setTitle('Team Overview')
      .addFields(summaryFields)
      .setColor(0x5865f2)
      .setTimestamp()
  );

  // Individual employee details (max 25 fields per embed, so we batch)
  const batchSize = 10;
  for (let i = 0; i < employees.length; i += batchSize) {
    const batch = employees.slice(i, i + batchSize);

    const detailEmbed = new EmbedBuilder()
      .setTitle(i === 0 ? 'Employee Details' : `Employee Details (cont. ${Math.floor(i / batchSize) + 1})`)
      .setColor(0x5865f2);

    batch.forEach(emp => {
      detailEmbed.addFields(
        { name: `${getStatusEmoji(emp.status)} ${emp.name}`, value: `*${emp.role_description || 'Team member'}*\nSlug: \`${emp.slug}\`\nStatus: ${emp.status}\n${emp.current_task ? `Task: ${emp.current_task}` : 'No active task'}`, inline: false }
      );
    });

    embeds.push(detailEmbed);
  }

  return embeds;
}

export function createWorkingStatusEmbed(employee: Employee, task: string): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(`${employee.name} - Working`)
    .setDescription(`Currently working on: ${task}`)
    .addFields(
      { name: 'Status', value: '🟡 Working', inline: true },
      { name: 'Started', value: new Date().toLocaleTimeString(), inline: true }
    )
    .setColor(0xffff00)
    .setTimestamp();
}

export function createIdleStatusEmbed(employee: Employee): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(`${employee.name} - Available`)
    .setDescription('Ready for new tasks')
    .addFields(
      { name: 'Status', value: '🟢 Idle', inline: true },
      { name: 'Last Activity', value: employee.updated_at ? new Date(employee.updated_at).toLocaleString() : 'N/A', inline: true }
    )
    .setColor(0x00ff00)
    .setTimestamp();
}

export function createWaitingApprovalEmbed(employee: Employee, reason: string): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(`${employee.name} - Waiting for Approval`)
    .setDescription(reason)
    .addFields(
      { name: 'Status', value: '🔵 Waiting', inline: true },
      { name: 'Since', value: new Date().toLocaleTimeString(), inline: true }
    )
    .setColor(0x0099ff)
    .setTimestamp();
}

function getStatusEmoji(status: string): string {
  const emojis: Record<string, string> = {
    idle: '🟢',
    working: '🟡',
    waiting_approval: '🔵',
    error: '🔴'
  };
  return emojis[status] || '⚪';
}
