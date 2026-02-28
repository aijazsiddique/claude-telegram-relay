import {
  Interaction,
  ChatInputCommandInteraction,
  ButtonInteraction,
  EmbedBuilder
} from 'discord.js';
import { getEmployee, getAllEmployees, createEmployee, deleteEmployee } from '../../employees/registry';
import { callEmployee } from '../../claude/client';
import { handleQuestionAnswer, handleActionApproval, handlePlanApproval } from '../ui/buttons';
import { createTask, updateTask, getRecentTasks, cancelTask } from '../../employees/registry';
import { resetEmployeeSession, addEmployeeMemory } from '../../employees/registry';
import { executeAndNotify } from '../../actions/executor';
import { supabase } from '../../db/supabase';

// Import client
import { client } from '../client';

export function setupInteractionHandler() {
  client.on('interactionCreate', handleInteraction);
}

export async function handleInteraction(interaction: Interaction) {
  if (interaction.isChatInputCommand()) {
    await handleSlashCommand(interaction);
  } else if (interaction.isButton()) {
    await handleButton(interaction);
  }
}

async function handleSlashCommand(interaction: ChatInputCommandInteraction) {
  const { commandName } = interaction;

  switch (commandName) {
    case 'research':
    case 'code':
    case 'content':
    case 'assistant':
      await handleEmployeeCommand(interaction, commandName);
      break;

    case 'all':
      await handleTeamCommand(interaction);
      break;

    case 'status':
      await handleStatusCommand(interaction);
      break;

    case 'tasks':
      await handleTasksCommand(interaction);
      break;

    case 'cancel':
      await handleCancelCommand(interaction);
      break;

    case 'remember':
      await handleRememberCommand(interaction);
      break;

    case 'reset':
      await handleResetCommand(interaction);
      break;

    case 'employee':
      await handleEmployeeManageCommand(interaction);
      break;

    default:
      await interaction.reply({
        content: 'Unknown command',
        ephemeral: true
      });
  }
}

async function handleEmployeeCommand(interaction: ChatInputCommandInteraction, commandName: string) {
  await interaction.deferReply();

  // Map command names to employee slugs
  const slugMap: Record<string, string> = {
    'research': 'researcher',
    'code': 'coder',
    'content': 'content',
    'assistant': 'assistant'
  };

  const slug = slugMap[commandName] || commandName;

  const employee = await getEmployee(slug);
  if (!employee) {
    await interaction.editReply(`Employee "${slug}" not found. Use \`/status\` to see available employees.`);
    return;
  }

  const task = interaction.options.getString('task', true);

  try {
    // Create task record
    const taskRecord = await createTask(employee.id, interaction.id, task);

    // Call the employee
    const response = await callEmployee(employee, task);

    // Update task
    await updateTask(taskRecord.id, 'completed', response);

    // Send response (handle Discord's limits)
    await sendLongEditReply(interaction, response);
  } catch (error) {
    console.error(`Error in ${slug} command:`, error);
    await interaction.editReply(`The ${employee.name} encountered an error. Please try again.`);
  }
}

async function handleTeamCommand(interaction: ChatInputCommandInteraction) {
  await interaction.deferReply();

  const question = interaction.options.getString('question', true);
  const employees = await getAllEmployees();

  if (employees.length === 0) {
    await interaction.editReply('No employees are currently available.');
    return;
  }

  // Show progress
  await interaction.editReply(`🔄 Gathering responses from ${employees.length} team members...`);

  // Call employees with timeout
  const TIMEOUT_MS = 60000; // 60 seconds per employee

  const results = await Promise.allSettled(
    employees.map(async (emp) => {
      const responsePromise = callEmployee(emp, question, { isTeamMeeting: true });

      // Add timeout
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Timeout')), TIMEOUT_MS);
      });

      try {
        const response = await Promise.race([responsePromise, timeoutPromise]);
        return { name: emp.name, slug: emp.slug, response };
      } catch (error: any) {
        return {
          name: emp.name,
          slug: emp.slug,
          response: `⚠️ ${emp.name} timed out or encountered an error: ${error.message}`
        };
      }
    })
  );

  // Format responses
  const responses: string[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      responses.push(`**${result.value.name}:**\n${result.value.response}`);
    } else {
      console.error('Team member failed:', result.reason);
      responses.push(`**Unknown:** ⚠️ Failed to respond`);
    }
  }

  if (responses.length === 0) {
    await interaction.editReply('All team members failed to respond.');
    return;
  }

  await sendLongEditReply(interaction, formatTeamResponse(responses));
}

async function handleStatusCommand(interaction: ChatInputCommandInteraction) {
  const employees = await getAllEmployees();

  if (employees.length === 0) {
    await interaction.reply({
      content: 'No employees are currently registered.',
      ephemeral: true
    });
    return;
  }

  const fields = employees.map(emp => ({
    name: emp.name,
    value: `${getStatusEmoji(emp.status)} ${emp.status}\n${emp.current_task || 'No current task'}`,
    inline: true
  }));

  const embed = new EmbedBuilder()
    .setTitle('Team Status')
    .addFields(fields)
    .setColor(0x5865f2)
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
}

async function handleTasksCommand(interaction: ChatInputCommandInteraction) {
  await interaction.deferReply();

  try {
    const tasks = await getRecentTasks(10);

    if (tasks.length === 0) {
      await interaction.editReply('No recent tasks found.');
      return;
    }

    const taskLines = tasks.map(task => {
      const status = getTaskStatusEmoji(task.status);
      const time = new Date(task.created_at).toLocaleString();
      return `${status} \`${task.id.slice(0, 8)}\` - ${task.input.slice(0, 50)}... (${time})`;
    });

    const embed = new EmbedBuilder()
      .setTitle('Recent Tasks')
      .setDescription(taskLines.join('\n'))
      .setColor(0x5865f2)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    console.error('Error fetching tasks:', error);
    await interaction.editReply('Failed to fetch recent tasks.');
  }
}

async function handleCancelCommand(interaction: ChatInputCommandInteraction) {
  const taskId = interaction.options.getString('task_id', true);

  try {
    const success = await cancelTask(taskId);

    if (success) {
      await interaction.reply({
        content: `Task \`${taskId}\` has been cancelled.`,
        ephemeral: true
      });
    } else {
      await interaction.reply({
        content: `Task \`${taskId}\` not found or cannot be cancelled.`,
        ephemeral: true
      });
    }
  } catch (error) {
    console.error('Error cancelling task:', error);
    await interaction.reply({
      content: 'Failed to cancel task.',
      ephemeral: true
    });
  }
}

async function handleRememberCommand(interaction: ChatInputCommandInteraction) {
  const employeeSlug = interaction.options.getString('employee', true);
  const memory = interaction.options.getString('memory', true);

  const employee = await getEmployee(employeeSlug);
  if (!employee) {
    await interaction.reply({
      content: `Employee "${employeeSlug}" not found. Use \`/status\` to see available employees.`,
      ephemeral: true
    });
    return;
  }

  try {
    await addEmployeeMemory(employee.id, memory);

    await interaction.reply({
      content: `Added memory for ${employee.name}: "${memory.slice(0, 100)}${memory.length > 100 ? '...' : ''}"`,
      ephemeral: true
    });
  } catch (error) {
    console.error('Error adding memory:', error);
    await interaction.reply({
      content: 'Failed to add memory.',
      ephemeral: true
    });
  }
}

async function handleResetCommand(interaction: ChatInputCommandInteraction) {
  const employeeSlug = interaction.options.getString('employee', true);

  const employee = await getEmployee(employeeSlug);
  if (!employee) {
    await interaction.reply({
      content: `Employee "${employeeSlug}" not found. Use \`/status\` to see available employees.`,
      ephemeral: true
    });
    return;
  }

  try {
    await resetEmployeeSession(employee.id);

    await interaction.reply({
      content: `Reset session for ${employee.name}. They will start fresh on the next task.`,
      ephemeral: true
    });
  } catch (error) {
    console.error('Error resetting session:', error);
    await interaction.reply({
      content: 'Failed to reset session.',
      ephemeral: true
    });
  }
}

async function handleEmployeeManageCommand(interaction: ChatInputCommandInteraction) {
  const subcommand = interaction.options.getSubcommand();

  switch (subcommand) {
    case 'list':
      await handleEmployeeList(interaction);
      break;
    case 'add':
      await handleEmployeeAdd(interaction);
      break;
    case 'remove':
      await handleEmployeeRemove(interaction);
      break;
    default:
      await interaction.reply({
        content: 'Unknown subcommand',
        ephemeral: true
      });
  }
}

async function handleEmployeeList(interaction: ChatInputCommandInteraction) {
  const employees = await getAllEmployees();

  if (employees.length === 0) {
    await interaction.reply({
      content: 'No employees registered.',
      ephemeral: true
    });
    return;
  }

  const lines = employees.map(emp =>
    `**${emp.name}** (\`${emp.slug}\`)\n└ ${emp.role_description}\n└ Skills: ${emp.skills?.join(', ') || 'None'}`
  );

  const embed = new EmbedBuilder()
    .setTitle('👥 Employee Registry')
    .setDescription(lines.join('\n\n'))
    .setColor(0x5865f2)
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
}

async function handleEmployeeAdd(interaction: ChatInputCommandInteraction) {
  const name = interaction.options.getString('name', true);
  const slug = interaction.options.getString('slug', true);
  const role = interaction.options.getString('role') || 'Team member';
  const skillsStr = interaction.options.getString('skills') || '';
  const skills = skillsStr.split(',').map(s => s.trim()).filter(Boolean);

  try {
    const employee = await createEmployee({
      name,
      slug,
      role_description: role,
      skills
    });

    const embed = new EmbedBuilder()
      .setTitle('✅ Employee Created')
      .addFields(
        { name: 'Name', value: employee.name, inline: true },
        { name: 'Slug', value: `\`${employee.slug}\``, inline: true },
        { name: 'Role', value: employee.role_description || 'N/A' },
        { name: 'Skills', value: employee.skills?.join(', ') || 'None' }
      )
      .setColor(0x00ff00)
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  } catch (error: any) {
    await interaction.reply({
      content: `❌ Failed to create employee: ${error.message}`,
      ephemeral: true
    });
  }
}

async function handleEmployeeRemove(interaction: ChatInputCommandInteraction) {
  const slug = interaction.options.getString('slug', true);

  // Prevent removing default employees
  const protectedSlugs = ['researcher', 'coder', 'content', 'assistant'];
  if (protectedSlugs.includes(slug)) {
    await interaction.reply({
      content: `❌ Cannot remove default employee "${slug}".`,
      ephemeral: true
    });
    return;
  }

  const success = await deleteEmployee(slug);

  if (success) {
    await interaction.reply({
      content: `✅ Employee "${slug}" has been removed.`,
      ephemeral: true
    });
  } else {
    await interaction.reply({
      content: `❌ Failed to remove employee "${slug}". They may not exist.`,
      ephemeral: true
    });
  }
}

async function handleButton(interaction: ButtonInteraction) {
  const parts = interaction.customId.split(':');
  const type = parts[0];
  const id = parts[1];
  const value = parts[2];

  try {
    if (type === 'answer') {
      await handleQuestionAnswer(interaction, id, value);
    } else if (type === 'action') {
      await handleActionApprovalWithExecution(interaction, id, value);
    } else if (type === 'plan') {
      await handlePlanApproval(interaction, id, value);
    } else if (type === 'cancel') {
      await handleTaskCancel(interaction, id);
    } else if (type === 'select_employee') {
      await handleEmployeeSelect(interaction, id);
    } else {
      await interaction.reply({
        content: 'Unknown button action',
        ephemeral: true
      });
    }
  } catch (error) {
    console.error('Button handler error:', error);
    await interaction.reply({
      content: 'Failed to process button action',
      ephemeral: true
    });
  }
}

async function handleActionApprovalWithExecution(
  interaction: ButtonInteraction,
  actionId: string,
  value: string
) {
  const isApproved = value === 'approve';

  // Update the action in the database
  const { data: action, error } = await supabase
    .from('pending_actions')
    .update({
      status: isApproved ? 'approved' : 'rejected'
    })
    .eq('id', actionId)
    .select()
    .single();

  if (error || !action) {
    await interaction.reply({
      content: 'Failed to record decision. The action may have expired.',
      ephemeral: true
    });
    return;
  }

  if (isApproved) {
    // Execute the action
    const result = await executeAndNotify(action);

    const embed = new EmbedBuilder()
      .setTitle(result.success ? 'Action Executed' : 'Action Failed')
      .setDescription(`**Action:** ${action.action_type}`)
      .addFields({
        name: 'Result',
        value: result.success
          ? (result.output?.slice(0, 500) || 'Completed successfully')
          : (result.error || 'Unknown error')
      })
      .setColor(result.success ? 0x00ff00 : 0xff0000)
      .setTimestamp();

    await interaction.update({
      embeds: [embed],
      components: []
    });
  } else {
    // Rejected
    const embed = new EmbedBuilder()
      .setTitle('Action Rejected')
      .setDescription(`**Action:** ${action.action_type}`)
      .setColor(0xff0000)
      .setTimestamp();

    await interaction.update({
      embeds: [embed],
      components: []
    });
  }
}

async function handleTaskCancel(interaction: ButtonInteraction, taskId: string) {
  const success = await cancelTask(taskId);

  if (success) {
    await interaction.update({
      content: `Task \`${taskId}\` has been cancelled.`,
      components: []
    });
  } else {
    await interaction.reply({
      content: `Task \`${taskId}\` not found or cannot be cancelled.`,
      ephemeral: true
    });
  }
}

async function handleEmployeeSelect(interaction: ButtonInteraction, employeeSlug: string) {
  const employee = await getEmployee(employeeSlug);

  if (!employee) {
    await interaction.reply({
      content: `Employee "${employeeSlug}" not found.`,
      ephemeral: true
    });
    return;
  }

  const embed = new EmbedBuilder()
    .setTitle(`${employee.name} Selected`)
    .setDescription(employee.role_description || 'Team member')
    .addFields(
      { name: 'Status', value: employee.status, inline: true },
      { name: 'Current Task', value: employee.current_task || 'No active task', inline: true }
    )
    .setColor(0x5865f2)
    .setTimestamp();

  await interaction.update({
    embeds: [embed],
    components: []
  });
}

async function sendLongEditReply(interaction: ChatInputCommandInteraction, content: string) {
  const maxLength = 2000;

  if (content.length <= maxLength) {
    await interaction.editReply(content);
    return;
  }

  // Split and send first chunk
  const chunks = splitMessage(content, maxLength);
  await interaction.editReply(chunks[0]);

  // Send remaining chunks as follow-up
  for (let i = 1; i < chunks.length; i++) {
    await interaction.followUp(chunks[i]);
  }
}

function splitMessage(content: string, maxLength: number): string[] {
  const chunks: string[] = [];

  while (content.length > 0) {
    if (content.length <= maxLength) {
      chunks.push(content);
      break;
    }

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

function getStatusEmoji(status: string): string {
  const emojis: Record<string, string> = {
    idle: '🟢',
    working: '🟡',
    waiting_approval: '🔵',
    error: '🔴'
  };
  return emojis[status] || '⚪';
}

function getTaskStatusEmoji(status: string): string {
  const emojis: Record<string, string> = {
    pending: '⏳',
    in_progress: '🔄',
    completed: '✅',
    failed: '❌',
    blocked: '🚫'
  };
  return emojis[status] || '❓';
}

function formatTeamResponse(responses: string[]): string {
  return responses.map((r, i) => `**Team Member ${i + 1}:**\n${r}`).join('\n\n---\n\n');
}
