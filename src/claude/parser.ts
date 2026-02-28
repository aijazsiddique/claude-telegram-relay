export interface ParsedOutput {
  response: string;
  actions: DetectedAction[];
  questions: DetectedQuestion[];
}

export interface DetectedAction {
  type: string;
  data: Record<string, unknown>;
  needsApproval: boolean;
}

export interface DetectedQuestion {
  text: string;
  options?: string[];
}

const ACTION_PATTERNS = [
  { pattern: /push(?:ing)?\s+to\s+(?:main|master|production)/i, type: 'git_push_main', needsApproval: true },
  { pattern: /delet(?:e|ing)\s+(?:file|folder)/i, type: 'delete_file', needsApproval: true },
  { pattern: /send(?:ing)?\s+(?:email|message)/i, type: 'send_message', needsApproval: true },
  { pattern: /drop(?:ping)?\s+table/i, type: 'drop_table', needsApproval: true },
];

export function parseOutput(output: string): ParsedOutput {
  const actions: DetectedAction[] = [];
  const questions: DetectedQuestion[] = [];

  // Detect actions
  for (const { pattern, type, needsApproval } of ACTION_PATTERNS) {
    if (pattern.test(output)) {
      actions.push({ type, data: {}, needsApproval });
    }
  }

  // Detect questions (simple pattern)
  const questionMatch = output.match(/(?:Which|What|Should|Do you want|Would you like)[^?]+\?/g);
  if (questionMatch) {
    for (const q of questionMatch) {
      questions.push({ text: q });
    }
  }

  return { response: output, actions, questions };
}
