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

import type { ToolCall } from '@headlamp-k8s/ai-common/tools/types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createTerminalApprovalHandler,
  describeToolCall,
  isApproval,
  setActiveAsk,
} from './approval.js';

const call = (id: string, name = 'srv__tool', args: Record<string, unknown> = {}): ToolCall => ({
  id,
  name,
  arguments: args,
  type: 'mcp',
});

afterEach(() => setActiveAsk(null));

describe('isApproval', () => {
  it.each(['y', 'Y', 'yes', ' YES ', 'Yes\n'])('accepts %j', answer => {
    expect(isApproval(answer)).toBe(true);
  });

  it.each(['', 'n', 'no', 'yep', 'yes please', 'ok'])('rejects %j', answer => {
    expect(isApproval(answer)).toBe(false);
  });
});

describe('describeToolCall', () => {
  it('shows the tool name and arguments without internal fields', () => {
    const text = describeToolCall(
      call('1', 'srv__tool', { path: '/tmp/a', _llmEnhanced: { enhanced: true } })
    );
    expect(text).toContain('Tool: srv__tool');
    expect(text).toContain('"path": "/tmp/a"');
    expect(text).not.toContain('_llmEnhanced');
  });

  it('truncates very long arguments', () => {
    const text = describeToolCall(call('1', 'srv__tool', { data: 'x'.repeat(5000) }));
    expect(text.length).toBeLessThan(1200);
    expect(text.endsWith('…')).toBe(true);
  });
});

describe('createTerminalApprovalHandler', () => {
  it('approves only the calls the user answers yes to', async () => {
    const answers = ['y', 'n', 'yes'];
    const ask = vi.fn(async (_question: string) => answers.shift() ?? 'n');
    const handler = createTerminalApprovalHandler({ ask });
    const approved = await handler.handleApproval([call('a'), call('b'), call('c')]);
    expect(approved).toEqual(['a', 'c']);
    expect(ask).toHaveBeenCalledTimes(3);
    expect(String(ask.mock.calls[0][0])).toContain('Tool: srv__tool');
  });

  it('uses the interactive session prompt when one is registered', async () => {
    const ask = vi.fn(async () => 'y');
    setActiveAsk(ask);
    const handler = createTerminalApprovalHandler({ canPrompt: () => false });
    expect(await handler.handleApproval([call('a')])).toEqual(['a']);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('denies every call and says why when nobody can answer', async () => {
    const log = vi.fn();
    const handler = createTerminalApprovalHandler({ canPrompt: () => false, log });
    expect(await handler.handleApproval([call('a', 'srv__x'), call('b', 'srv__y')])).toEqual([]);
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0][0]).toContain('srv__x, srv__y');
    expect(log.mock.calls[0][0]).toContain('--auto-approve');
  });
});
