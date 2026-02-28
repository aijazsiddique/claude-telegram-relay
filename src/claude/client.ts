import { spawn } from 'child_process';
import { Employee } from '../employees/types';
import { updateEmployee } from '../employees/registry';
import { getActiveSession, createSession, updateSessionActivity } from '../employees/session';
import { buildPrompt } from './prompt';
import { parseOutput } from './parser';

const CLAUDE_PATH = process.env.CLAUDE_PATH || 'claude';

export async function callEmployee(
  employee: Employee,
  prompt: string,
  options?: { images?: string[]; isTeamMeeting?: boolean }
): Promise<string> {
  // Mark employee as working
  await updateEmployee(employee.id, {
    status: 'working',
    current_task: prompt.slice(0, 100)
  });

  try {
    // Get or create session
    let session = await getActiveSession(employee.id);

    // Build args
    const args = [
      '-p', buildPrompt(employee, prompt, options),
      '--output-format', 'text'
    ];

    if (session?.claude_session_id) {
      args.push('--resume', session.claude_session_id);
    }

    // Spawn Claude in employee's directory
    const output = await runClaude(args, employee.project_dir);

    // Extract session ID from output
    const sessionIdMatch = output.match(/Session ID: ([a-f0-9-]+)/i);
    const newSessionId = sessionIdMatch?.[1];

    // Update session
    if (newSessionId) {
      if (session) {
        await updateSessionActivity(session.id);
      } else {
        session = await createSession(employee.id, newSessionId);
      }
      await updateEmployee(employee.id, { session_id: newSessionId });
    }

    // Parse output for actions/questions
    const parsed = parseOutput(output);

    // Mark employee as idle
    await updateEmployee(employee.id, {
      status: 'idle',
      current_task: null
    });

    return parsed.response;
  } catch (error) {
    await updateEmployee(employee.id, {
      status: 'idle',
      current_task: null
    });
    throw error;
  }
}

function runClaude(args: string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    // Remove CLAUDECODE env var to allow nested Claude sessions
    const env = { ...process.env };
    delete env.CLAUDECODE;
    delete env.CLAUDE_CODE;

    const proc = spawn(CLAUDE_PATH, args, {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => { stdout += data; });
    proc.stderr.on('data', (data) => { stderr += data; });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(`Claude exited with code ${code}: ${stderr}`));
      }
    });

    proc.on('error', (err) => reject(err));
  });
}
