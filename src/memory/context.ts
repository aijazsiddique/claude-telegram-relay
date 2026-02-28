import { EmployeeMemory, Employee } from '../employees/types';
import { getEmployeeMemories, searchEmployeeMemory, getSharedMemory } from './index';

export interface MemoryContext {
  relevantMemories: EmployeeMemory[];
  recentMemories: EmployeeMemory[];
  sharedMemories: EmployeeMemory[];
}

export async function buildContext(
  employee: Employee,
  currentPrompt: string
): Promise<MemoryContext> {
  // Get relevant memories via semantic search
  const relevantMemories = await searchEmployeeMemory(
    employee.id,
    currentPrompt,
    5
  );

  // Get recent high-importance memories
  const recentMemories = await getEmployeeMemories(employee.id, 10);

  // Get shared company memories
  const sharedMemories = await getSharedMemory(5);

  return {
    relevantMemories,
    recentMemories,
    sharedMemories
  };
}

export function formatContextForPrompt(context: MemoryContext): string {
  const parts: string[] = [];

  if (context.relevantMemories.length > 0) {
    parts.push('## Relevant Context');
    context.relevantMemories.forEach(m => {
      parts.push(`- [${m.type}] ${m.content}`);
    });
  }

  if (context.sharedMemories.length > 0) {
    parts.push('\n## Company Knowledge');
    context.sharedMemories.forEach(m => {
      parts.push(`- ${m.content}`);
    });
  }

  return parts.join('\n');
}

export function formatMemoryForDisplay(memory: EmployeeMemory): string {
  const typeEmoji: Record<string, string> = {
    fact: '📚',
    goal: '🎯',
    preference: '⚙️',
    task: '📋'
  };

  const emoji = typeEmoji[memory.type] || '📝';
  const importance = '⭐'.repeat(Math.min(memory.importance, 5));

  return `${emoji} **[${memory.type}]** ${memory.content}\n   ${importance} | ${new Date(memory.created_at).toLocaleDateString()}`;
}

export function summarizeMemories(memories: EmployeeMemory[]): string {
  if (memories.length === 0) return 'No memories yet.';

  const byType: Record<string, EmployeeMemory[]> = {
    fact: [],
    goal: [],
    preference: [],
    task: []
  };

  memories.forEach(m => {
    if (byType[m.type]) {
      byType[m.type].push(m);
    }
  });

  const parts: string[] = [];

  if (byType.goal.length > 0) {
    parts.push(`**Goals:** ${byType.goal.map(g => g.content).join('; ')}`);
  }

  if (byType.preference.length > 0) {
    parts.push(`**Preferences:** ${byType.preference.map(p => p.content).join('; ')}`);
  }

  if (byType.fact.length > 0) {
    parts.push(`**Facts:** ${byType.fact.length} stored`);
  }

  return parts.join('\n') || 'No significant memories.';
}

export function extractKeyInformation(context: MemoryContext): string[] {
  const keyInfo: string[] = [];

  // Extract high-importance memories
  context.relevantMemories
    .filter(m => m.importance >= 7)
    .forEach(m => keyInfo.push(m.content));

  // Extract goals
  context.recentMemories
    .filter(m => m.type === 'goal')
    .forEach(m => keyInfo.push(`Goal: ${m.content}`));

  // Extract shared knowledge
  context.sharedMemories
    .filter(m => m.importance >= 5)
    .forEach(m => keyInfo.push(`Company: ${m.content}`));

  return keyInfo;
}
