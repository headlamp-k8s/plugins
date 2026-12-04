/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { redactSecrets } from '@headlamp-k8s/ai-common/security/redactSecrets';
import type { ToolApprovalHandler } from '@headlamp-k8s/ai-common/tools/approval/ToolApprovalManager';
import type { ToolCall } from '@headlamp-k8s/ai-common/tools/types';
import * as readline from 'readline';

/** Asks a question on the terminal and resolves with the typed answer. */
export type AskFunction = (question: string) => Promise<string>;

let activeAsk: AskFunction | null = null;
let terminalInputClosed = false;

/**
 * Registers the prompt of the running interactive session, so approval
 * questions reuse its readline interface instead of competing for stdin.
 */
export function setActiveAsk(ask: AskFunction | null): void {
  activeAsk = ask;
}

/** Asks one question on a temporary readline interface. */
const askOnce: AskFunction = question =>
  new Promise(resolve => {
    if (terminalInputClosed) {
      resolve('');
      return;
    }

    const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
    let answered = false;
    let settled = false;
    const resolveOnce = (answer: string) => {
      if (settled) return;
      settled = true;
      resolve(answer);
    };

    rl.once('close', () => {
      if (!answered) terminalInputClosed = true;
      resolveOnce('');
    });
    rl.question(question, answer => {
      answered = true;
      resolveOnce(answer);
      rl.close();
    });
  });

/** Limits how much of the arguments is shown in the prompt. */
const MAX_ARGUMENT_CHARS = 1000;

/** Formats a tool call for the approval prompt, hiding secret values. */
export function describeToolCall(toolCall: ToolCall): string {
  const { _llmEnhanced, ...args } = toolCall.arguments ?? {};
  void _llmEnhanced;
  let text = redactSecrets(JSON.stringify(args, null, 2));
  if (text.length > MAX_ARGUMENT_CHARS) text = `${text.slice(0, MAX_ARGUMENT_CHARS)}…`;
  return `Tool: ${toolCall.name}\nArguments: ${text}`;
}

/** Whether an answer means yes. */
export function isApproval(answer: string): boolean {
  return /^\s*y(es)?\s*$/i.test(answer);
}

/** Options for {@link createTerminalApprovalHandler}. */
export interface TerminalApprovalOptions {
  /** Asks a question. Defaults to the interactive session prompt, then a one-off prompt. */
  ask?: AskFunction;
  /** Whether a person can answer prompts. Defaults to stdin and stderr being terminals. */
  canPrompt?: () => boolean;
  /** Writes notices. Defaults to stderr. */
  log?: (message: string) => void;
}

/**
 * Creates the approval handler used when `--auto-approve` is not set.
 *
 * Each tool call is shown on the terminal and runs only after the user answers
 * yes. When nobody can answer (stdin is piped or the output is not a terminal),
 * calls are denied instead of waiting forever.
 */
export function createTerminalApprovalHandler(
  options: TerminalApprovalOptions = {}
): ToolApprovalHandler {
  const log = options.log ?? ((message: string) => console.error(message));
  const canPrompt =
    options.canPrompt ?? (() => Boolean(process.stdin.isTTY && process.stderr.isTTY));

  return {
    async handleApproval(toolCalls: ToolCall[]): Promise<string[]> {
      const ask = options.ask ?? (canPrompt() ? activeAsk ?? askOnce : null);
      if (!ask) {
        log(
          `Denied ${toolCalls.map(call => call.name).join(', ')}: approval is needed but no ` +
            'terminal is available. Run interactively or pass --auto-approve.'
        );
        return [];
      }

      const approved: string[] = [];
      for (const toolCall of toolCalls) {
        const answer = await ask(`\n${describeToolCall(toolCall)}\nAllow this tool call? [y/N] `);
        if (isApproval(answer)) approved.push(toolCall.id);
      }
      return approved;
    },
  };
}
