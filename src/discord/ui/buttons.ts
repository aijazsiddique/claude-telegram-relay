import {
  ButtonInteraction,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder
} from 'discord.js';
import { supabase } from '../../db/supabase';

/**
 * Handle question answer button clicks
 */
export async function handleQuestionAnswer(
  interaction: ButtonInteraction,
  questionId: string,
  answer: string
): Promise<void> {
  // Update the question in the database
  const { data, error } = await supabase
    .from('pending_questions')
    .update({
      status: 'answered',
      answer: answer,
      answered_at: new Date().toISOString()
    })
    .eq('id', questionId)
    .select()
    .single();

  if (error || !data) {
    await interaction.reply({
      content: 'Failed to record answer. The question may have expired.',
      ephemeral: true
    });
    return;
  }

  // Update the original message
  const embed = new EmbedBuilder()
    .setTitle('Question Answered')
    .setDescription(`**Question:** ${data.question_text}\n**Answer:** ${answer}`)
    .setColor(0x00ff00)
    .setTimestamp();

  await interaction.update({
    embeds: [embed],
    components: []
  });

  // Notify the employee's task that an answer was received
  // This would typically be handled by a database trigger or the employee polling
}

/**
 * Handle action approval/rejection button clicks
 */
export async function handleActionApproval(
  interaction: ButtonInteraction,
  actionId: string,
  approved: string
): Promise<void> {
  const isApproved = approved === 'approve';

  // Update the action in the database
  const { data, error } = await supabase
    .from('pending_actions')
    .update({
      status: isApproved ? 'approved' : 'rejected'
    })
    .eq('id', actionId)
    .select()
    .single();

  if (error || !data) {
    await interaction.reply({
      content: 'Failed to record decision. The action may have expired.',
      ephemeral: true
    });
    return;
  }

  // Update the original message
  const embed = new EmbedBuilder()
    .setTitle(isApproved ? 'Action Approved' : 'Action Rejected')
    .setDescription(`**Action:** ${data.action_type}\n**Decision:** ${isApproved ? 'Approved' : 'Rejected'}`)
    .addFields({
      name: 'Details',
      value: formatActionData(data.action_data)
    })
    .setColor(isApproved ? 0x00ff00 : 0xff0000)
    .setTimestamp();

  await interaction.update({
    embeds: [embed],
    components: []
  });
}

/**
 * Handle plan approval/rejection button clicks
 */
export async function handlePlanApproval(
  interaction: ButtonInteraction,
  planId: string,
  value: string
): Promise<void> {
  // Update the plan in the database (using pending_questions table for plans)
  const status = value === 'approve' ? 'approved' : value === 'reject' ? 'rejected' : 'modify_requested';

  const { data, error } = await supabase
    .from('pending_questions')
    .update({
      status: 'answered',
      answer: status,
      answered_at: new Date().toISOString()
    })
    .eq('id', planId)
    .select()
    .single();

  if (error || !data) {
    await interaction.reply({
      content: 'Failed to record decision. The plan may have expired.',
      ephemeral: true
    });
    return;
  }

  // Update the original message
  let title: string;
  let color: number;

  switch (value) {
    case 'approve':
      title = 'Plan Approved';
      color = 0x00ff00;
      break;
    case 'reject':
      title = 'Plan Rejected';
      color = 0xff0000;
      break;
    default:
      title = 'Plan Modification Requested';
      color = 0xff9900;
  }

  const embed = new EmbedBuilder()
    .setTitle(title)
    .setDescription(`**Plan:** ${data.question_text}`)
    .setColor(color)
    .setTimestamp();

  await interaction.update({
    embeds: [embed],
    components: []
  });
}

/**
 * Create buttons for question options
 */
export function createQuestionButtons(
  questionId: string,
  options: Array<{ label: string; value: string }>
): ActionRowBuilder<ButtonBuilder> {
  const row = new ActionRowBuilder<ButtonBuilder>();

  options.forEach((opt) => {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`answer:${questionId}:${opt.value}`)
        .setLabel(opt.label)
        .setStyle(ButtonStyle.Primary)
    );
  });

  return row;
}

/**
 * Create approve/reject buttons for actions
 */
export function createActionButtons(actionId: string): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId(`action:${actionId}:approve`)
        .setLabel('Approve')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`action:${actionId}:reject`)
        .setLabel('Reject')
        .setStyle(ButtonStyle.Danger)
    );
}

/**
 * Create approve/reject buttons for plans
 */
export function createPlanButtons(planId: string): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId(`plan:${planId}:approve`)
        .setLabel('Approve')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`plan:${planId}:modify`)
        .setLabel('Modify')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`plan:${planId}:reject`)
        .setLabel('Reject')
        .setStyle(ButtonStyle.Danger)
    );
}

/**
 * Create a cancel button for tasks
 */
export function createCancelButton(taskId: string): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId(`cancel:${taskId}`)
        .setLabel('Cancel Task')
        .setStyle(ButtonStyle.Danger)
    );
}

/**
 * Create quick action buttons for common responses
 */
export function createQuickResponseButtons(questionId: string): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId(`answer:${questionId}:yes`)
        .setLabel('Yes')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`answer:${questionId}:no`)
        .setLabel('No')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`answer:${questionId}:skip`)
        .setLabel('Skip')
        .setStyle(ButtonStyle.Secondary)
    );
}

/**
 * Create employee quick-select buttons
 */
export function createEmployeeSelectButtons(
  employees: Array<{ slug: string; name: string }>
): ActionRowBuilder<ButtonBuilder>[] {
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  let currentRow = new ActionRowBuilder<ButtonBuilder>();
  let buttonCount = 0;

  employees.forEach((emp) => {
    if (buttonCount >= 5) {
      rows.push(currentRow);
      currentRow = new ActionRowBuilder<ButtonBuilder>();
      buttonCount = 0;
    }

    currentRow.addComponents(
      new ButtonBuilder()
        .setCustomId(`select_employee:${emp.slug}`)
        .setLabel(emp.name)
        .setStyle(ButtonStyle.Primary)
    );
    buttonCount++;
  });

  if (buttonCount > 0) {
    rows.push(currentRow);
  }

  return rows;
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
