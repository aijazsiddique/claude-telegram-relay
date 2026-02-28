import { SlashCommandBuilder } from 'discord.js';

export const commands = [
  new SlashCommandBuilder()
    .setName('research')
    .setDescription('Ask the Researcher')
    .addStringOption(opt =>
      opt.setName('task')
        .setDescription('What to research')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('code')
    .setDescription('Ask the Coder')
    .addStringOption(opt =>
      opt.setName('task')
        .setDescription('Coding task')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('content')
    .setDescription('Ask the Content Writer')
    .addStringOption(opt =>
      opt.setName('task')
        .setDescription('Content to create')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('assistant')
    .setDescription('Ask the General Assistant')
    .addStringOption(opt =>
      opt.setName('task')
        .setDescription('What you need')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('all')
    .setDescription('Ask all employees (team meeting)')
    .addStringOption(opt =>
      opt.setName('question')
        .setDescription('Question for the team')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('status')
    .setDescription('Show all employee statuses'),

  new SlashCommandBuilder()
    .setName('tasks')
    .setDescription('Show pending/recent tasks'),

  new SlashCommandBuilder()
    .setName('cancel')
    .setDescription('Cancel a running task')
    .addStringOption(opt =>
      opt.setName('task_id')
        .setDescription('Task ID to cancel')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('remember')
    .setDescription('Add a memory for an employee')
    .addStringOption(opt =>
      opt.setName('employee')
        .setDescription('Employee slug (researcher, coder, content, assistant)')
        .setRequired(true)
    )
    .addStringOption(opt =>
      opt.setName('memory')
        .setDescription('What to remember')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('reset')
    .setDescription('Reset an employee session')
    .addStringOption(opt =>
      opt.setName('employee')
        .setDescription('Employee slug (researcher, coder, content, assistant)')
        .setRequired(true)
    ),

  // Employee management command
  new SlashCommandBuilder()
    .setName('employee')
    .setDescription('Manage employees')
    .addSubcommand(sub =>
      sub.setName('list')
        .setDescription('List all employees')
    )
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add a new employee')
        .addStringOption(opt => opt.setName('name').setDescription('Employee name').setRequired(true))
        .addStringOption(opt => opt.setName('slug').setDescription('Short identifier (e.g., "designer")').setRequired(true))
        .addStringOption(opt => opt.setName('role').setDescription('Role description').setRequired(false))
        .addStringOption(opt => opt.setName('skills').setDescription('Comma-separated skills').setRequired(false))
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove an employee')
        .addStringOption(opt => opt.setName('slug').setDescription('Employee slug to remove').setRequired(true))
    ),
];
