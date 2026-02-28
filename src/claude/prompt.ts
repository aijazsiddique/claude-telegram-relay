import { Employee } from '../employees/types';

export function buildPrompt(
  employee: Employee,
  userPrompt: string,
  options?: { images?: string[]; isTeamMeeting?: boolean }
): string {
  let systemContext = `You are ${employee.name}, a specialized AI employee.
Role: ${employee.role_description || 'General assistant'}
Skills: ${employee.skills?.join(', ') || 'General'}

Respond concisely and professionally. If you need clarification, ask specific questions.`;

  // For team meetings, request shorter responses
  if (options?.isTeamMeeting) {
    systemContext += `

This is a team meeting. Keep your response to 2-3 sentences max. Be direct and actionable from your ${employee.name} perspective.`;
  }

  let prompt = systemContext + '\n\n---\n\n' + userPrompt;

  if (options?.images?.length) {
    prompt += '\n\n[Images attached: ' + options.images.join(', ') + ']';
  }

  return prompt;
}
