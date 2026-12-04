/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import type { ConversationMessage } from '@headlamp-k8s/ai-common/conversation/types';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { runAxe } from '../../../testing/runAxe';
import ProactiveDiagnosisSection from '../../assistant/ProactiveDiagnosisSection/ProactiveDiagnosisSection';
import {
  baseDiagnosisArgs,
  createDiagnosis,
} from '../../assistant/ProactiveDiagnosisSection/ProactiveDiagnosisSection.stories';
import TextStreamContainer, {
  type ContentRendererSlotProps,
  type EditorDialogSlotProps,
  type TextStreamContainerProps,
} from './TextStreamContainer';
import { basicHistory, liveThinkingSteps } from './TextStreamContainer.stories';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string | number>) =>
      key.replace(/{{(\w+)}}/g, (_, name: string) => String(values?.[name] ?? '')),
  }),
}));
vi.mock('@iconify/react', () => ({
  Icon: ({ icon, ...props }: { icon: string; 'aria-hidden'?: boolean | 'true' | 'false' }) => (
    <span data-icon={icon} {...props} />
  ),
}));
vi.mock('../../agent/AgentThinkingSteps/AgentThinkingSteps', () => ({
  default: ({ steps }: { steps: unknown[] }) => <div>Live steps: {steps.length}</div>,
}));
vi.mock('../../assistant/AgentThinkingBlock/AgentThinkingBlock', () => ({
  default: ({ steps, isActive }: { steps: unknown[]; isActive: boolean }) => (
    <div>{`Thinking block: ${steps.length}, active: ${isActive}`}</div>
  ),
}));
vi.mock('../../common/InlineToolConfirmation/InlineToolConfirmation', () => ({
  default: ({ toolCalls }: { toolCalls: unknown[] }) => (
    <div>Confirm tools: {toolCalls.length}</div>
  ),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Renderer({ content, onYamlDetected, promptWidth }: ContentRendererSlotProps) {
  return (
    <div data-width={promptWidth}>
      {content}
      <button onClick={() => onYamlDetected?.('kind: Pod', 'Pod')}>Open YAML</button>
    </div>
  );
}

function Editor({
  open,
  onClose,
  yamlContent,
  title,
  onSuccess,
  onFailure,
}: EditorDialogSlotProps) {
  return open ? (
    <div role="dialog" aria-label="YAML editor">
      <span>{title}</span>
      <pre>{yamlContent}</pre>
      <button onClick={() => onSuccess?.({ applied: true })}>Succeed</button>
      <button onClick={() => onFailure?.(new Error('failed'), 'apply', { kind: 'Pod' })}>
        Fail
      </button>
      <button onClick={onClose}>Close editor</button>
    </div>
  ) : null;
}

function renderStream(overrides: Partial<TextStreamContainerProps> = {}): TextStreamContainerProps {
  const props: TextStreamContainerProps = {
    history: basicHistory,
    isLoading: false,
    apiError: null,
    ContentRendererSlot: Renderer,
    EditorDialogSlot: Editor,
    ...overrides,
  };
  render(<TextStreamContainer {...props} />);
  return props;
}

it.each([
  { clusters: ['chat-cluster'], expected: 'chat-cluster' },
  { clusters: ['cluster-a', 'cluster-b'], expected: null },
])('carries response-scoped YAML targets: $clusters', ({ clusters, expected }) => {
  const onYamlAction = vi.fn();
  renderStream({
    history: [
      { role: 'user', content: 'Suggest a manifest for these resources.' },
      ...clusters.map((cluster, index) => ({
        role: 'tool',
        content: '{}',
        toolCallId: `call-${index}`,
        cluster,
      })),
      { role: 'assistant', content: 'Suggested manifest.' },
    ],
    onYamlAction,
  });
  fireEvent.click(screen.getByRole('button', { name: 'Open YAML' }));
  expect(onYamlAction).toHaveBeenCalledWith('kind: Pod', 'Apply Pod', 'Pod', false, expected);
});

it('keeps an older manifest bound to its own request rather than the latest cluster', () => {
  const onYamlAction = vi.fn();
  renderStream({
    history: [
      { role: 'user', content: 'Inspect cluster A.' },
      { role: 'tool', content: '{}', toolCallId: 'a', cluster: 'cluster-a' },
      { role: 'assistant', content: 'Manifest for A.' },
      { role: 'user', content: 'Now inspect cluster B.' },
      { role: 'tool', content: '{}', toolCallId: 'b', cluster: 'cluster-b' },
      { role: 'assistant', content: 'Manifest for B.' },
    ],
    onYamlAction,
  });
  const buttons = screen.getAllByRole('button', { name: 'Open YAML' });
  fireEvent.click(buttons[0]);
  fireEvent.click(buttons[1]);
  expect(onYamlAction).toHaveBeenNthCalledWith(
    1,
    'kind: Pod',
    'Apply Pod',
    'Pod',
    false,
    'cluster-a'
  );
  expect(onYamlAction).toHaveBeenNthCalledWith(
    2,
    'kind: Pod',
    'Apply Pod',
    'Pod',
    false,
    'cluster-b'
  );
});

it('preserves the target for a host editor slot without an external YAML action', () => {
  function TargetEditor({ open, targetCluster }: EditorDialogSlotProps) {
    return open ? <div role="dialog">{targetCluster}</div> : null;
  }
  renderStream({
    history: [
      { role: 'user', content: 'Inspect the workload.' },
      { role: 'tool', content: '{}', toolCallId: 'target', cluster: 'chat-cluster' },
      { role: 'assistant', content: 'Manifest.' },
    ],
    EditorDialogSlot: TargetEditor,
  });
  fireEvent.click(screen.getByRole('button', { name: 'Open YAML' }));
  expect(screen.getByRole('dialog').textContent).toBe('chat-cluster');
});

it('keeps each YAML callback stable while using the latest host handler', () => {
  const callbacks: Array<ContentRendererSlotProps['onYamlDetected']> = [];
  function StableRenderer(props: ContentRendererSlotProps) {
    callbacks.push(props.onYamlDetected);
    return <Renderer {...props} />;
  }
  const history: ConversationMessage[] = [
    { role: 'user', content: 'Inspect the workload.' },
    { role: 'tool', content: '{}', toolCallId: 'target', cluster: 'chat-cluster' },
    { role: 'assistant', content: 'Manifest.' },
  ];
  const first = vi.fn();
  const latest = vi.fn();
  const props = { history, isLoading: false, apiError: null, ContentRendererSlot: StableRenderer };
  const { rerender } = render(<TextStreamContainer {...props} onYamlAction={first} />);
  rerender(<TextStreamContainer {...props} onYamlAction={latest} />);
  expect(callbacks.at(-1)).toBe(callbacks[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Open YAML' }));
  expect(first).not.toHaveBeenCalled();
  expect(latest).toHaveBeenCalledWith('kind: Pod', 'Apply Pod', 'Pod', false, 'chat-cluster');
});

it('renders Storybook conversation semantics and passes axe', async () => {
  render(
    <main>
      <TextStreamContainer
        history={basicHistory}
        isLoading={false}
        apiError={null}
        ContentRendererSlot={Renderer}
        EditorDialogSlot={Editor}
      />
    </main>
  );
  expect(screen.getByRole('log', { name: 'Conversation messages' })).toBeTruthy();
  expect(screen.getByText('You')).toBeTruthy();
  expect(screen.getByText('AI Assistant')).toBeTruthy();
  expect(screen.getByText('How do I list pods?')).toBeTruthy();
  await expect(runAxe()).resolves.toEqual([]);
});

it('contains overscroll within the conversation log', () => {
  renderStream();

  expect(
    getComputedStyle(screen.getByRole('log', { name: 'Conversation messages' })).overscrollBehavior
  ).toBe('contain');
});

it('places host diagnosis content inside the conversation scroll area', () => {
  renderStream({ beforeMessages: <section aria-label="AI diagnoses">Diagnosis result</section> });

  const log = screen.getByRole('log', { name: 'Conversation messages' });
  expect(log.contains(screen.getByRole('region', { name: 'AI diagnoses' }))).toBe(true);
  expect(log.textContent).toContain('How do I list pods?');
});

it('shows a mutation error once while retaining its separately recorded tool provenance', () => {
  const content = 'Mutation was forbidden.';
  renderStream({
    history: [
      { role: 'user', content: 'Apply the change.' },
      {
        role: 'tool',
        cluster: 'cluster-b',
        content,
        error: true,
        alreadyDisplayed: true,
      },
      { role: 'assistant', content, error: true },
    ],
  });
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(screen.getAllByText(content)).toHaveLength(1);
});

it.each([
  { name: 'greeting', history: [{ role: 'assistant', content: 'Welcome back.' }] },
  { name: 'existing conversation', history: basicHistory },
] satisfies Array<{ name: string; history: ConversationMessage[] }>)(
  'preserves diagnosis navigation through pending and later $name history scrolling',
  ({ history }) => {
    vi.useFakeTimers();
    const onScrollComplete = vi.fn();
    const diagnosisProps = {
      ...baseDiagnosisArgs,
      diagnoses: [createDiagnosis({ diagnosis: 'A cached diagnosis answer.' })],
      onScrollComplete,
    };
    const props = { isLoading: true, apiError: null, ContentRendererSlot: Renderer };
    const { rerender } = render(
      <TextStreamContainer
        {...props}
        history={history}
        beforeMessages={
          <ProactiveDiagnosisSection {...diagnosisProps} scrollToEventUid="event-1" />
        }
      />
    );
    const log = screen.getByRole('log', { name: 'Conversation messages' });
    const header = screen.getByRole('button', { name: /^Pod\// });
    const scrollIntoView = vi.fn();
    const scrollTo = vi.fn((options: { top: number }) => {
      log.scrollTop = options.top;
    });
    Object.defineProperties(log, {
      scrollHeight: { configurable: true, value: 2000 },
      clientHeight: { configurable: true, value: 200 },
      scrollTop: { configurable: true, writable: true, value: 0 },
      scrollTo: { configurable: true, value: scrollTo },
      getBoundingClientRect: { value: () => new DOMRect(0, 0, 500, 200) },
    });
    for (const message of log.querySelectorAll('[data-message-index]')) {
      Object.defineProperty(message, 'getBoundingClientRect', {
        value: () => new DOMRect(0, 1800, 500, 80),
      });
    }
    // An already-visible header causes no scroll event.
    Object.defineProperty(header, 'scrollIntoView', { value: scrollIntoView });
    act(() => vi.advanceTimersByTime(150));

    expect(onScrollComplete).toHaveBeenCalledOnce();
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(header);
    expect(log.scrollTop).toBe(0);
    expect(scrollTo).not.toHaveBeenCalled();

    rerender(
      <TextStreamContainer
        {...props}
        history={[...history, { role: 'assistant', content: 'A later streamed update.' }]}
        beforeMessages={<ProactiveDiagnosisSection {...diagnosisProps} scrollToEventUid={null} />}
      />
    );
    act(() => vi.advanceTimersByTime(150));
    expect(log.scrollTop).toBe(0);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(header);
    expect(screen.getByRole('button', { name: /scroll to bottom/i })).toBeTruthy();
  }
);

it('supports Home and End in the focused scroll area without intercepting child controls', () => {
  renderStream();
  const log = screen.getByRole('log', { name: 'Conversation messages' });
  const scrollTo = vi.fn();
  Object.defineProperties(log, {
    scrollHeight: { configurable: true, value: 1000 },
    scrollTo: { configurable: true, value: scrollTo },
  });
  fireEvent.keyDown(log, { key: 'Home' });
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' });
  fireEvent.keyDown(log, { key: 'End' });
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 1000, behavior: 'smooth' });
  fireEvent.keyDown(screen.getByRole('button', { name: 'Open YAML' }), { key: 'Home' });
  expect(scrollTo).toHaveBeenCalledTimes(2);
});

it('filters hidden messages and extracts validated tool follow-up text', () => {
  const history: ConversationMessage[] = [
    { role: 'system', content: 'hidden system' },
    { role: 'tool', content: 'hidden tool', toolCallId: 'call-1' },
    {
      role: 'tool',
      content: '{"shouldProcessFollowUp":true,"message":"follow-up ready"}',
    },
    { role: 'tool', content: '{"shouldProcessFollowUp":true,"message":{"bad":true}}' },
    { role: 'tool', content: 'LOGS_BUTTON:{"data":{"logs":"visible"}}', toolCallId: 'logs' },
    { role: 'user', content: '' },
    { role: 'assistant', content: '' },
  ];
  renderStream({ history });
  expect(screen.queryByText('hidden system')).toBeNull();
  expect(screen.queryByText('hidden tool')).toBeNull();
  expect(screen.getByText('follow-up ready')).toBeTruthy();
  expect(screen.getByText(/shouldProcessFollowUp/)).toBeTruthy();
  expect(screen.getByText(/LOGS_BUTTON/)).toBeTruthy();
});

it.each(['Home', 'End'] as const)('%s sets follow mode for later streamed history updates', key => {
  vi.useFakeTimers();
  const props = { isLoading: true, apiError: null, ContentRendererSlot: Renderer };
  const { rerender } = render(<TextStreamContainer {...props} history={basicHistory} />);
  const log = screen.getByRole('log', { name: 'Conversation messages' });
  const scrollTo = vi.fn((options: { top: number }) => {
    log.scrollTop = Math.min(800, options.top);
  });
  Object.defineProperties(log, {
    scrollHeight: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 200 },
    scrollTop: { configurable: true, writable: true, value: 800 },
    scrollTo: { configurable: true, value: scrollTo },
  });
  if (key === 'End') {
    vi.advanceTimersByTime(500);
    log.scrollTop = 0;
    fireEvent.scroll(log);
    scrollTo.mockClear();
  }
  fireEvent.keyDown(log, { key });
  vi.advanceTimersByTime(150);
  expect(scrollTo).toHaveBeenCalledTimes(1);
  scrollTo.mockClear();
  rerender(
    <TextStreamContainer
      {...props}
      history={[...basicHistory, { role: 'assistant', content: 'streamed update' }]}
    />
  );
  vi.advanceTimersByTime(150);
  expect(scrollTo).toHaveBeenCalledTimes(key === 'Home' ? 0 : 1);
  if (key === 'Home') {
    expect(screen.getByRole('button', { name: /scroll to bottom/i })).toBeTruthy();
  } else {
    expect(screen.queryByRole('button', { name: /scroll to bottom/i })).toBeNull();
  }
});

it('shows and clears content-filter guidance as history changes', () => {
  const filtered: ConversationMessage[] = [
    { role: 'assistant', content: 'blocked', contentFilterError: true },
  ];
  const { rerender } = render(
    <TextStreamContainer
      history={filtered}
      isLoading={false}
      apiError={null}
      ContentRendererSlot={Renderer}
      EditorDialogSlot={Editor}
    />
  );
  expect(screen.getByText(/Some requests have been blocked/)).toBeTruthy();
  expect(screen.getByText(/Tip: Focus your question/)).toBeTruthy();
  rerender(
    <TextStreamContainer
      history={basicHistory}
      isLoading={false}
      apiError={null}
      ContentRendererSlot={Renderer}
      EditorDialogSlot={Editor}
    />
  );
  expect(screen.queryByText(/Some requests have been blocked/)).toBeNull();
});

it('opens the editor or delegates YAML actions and forwards operation callbacks', () => {
  const onSuccess = vi.fn();
  const onFailure = vi.fn();
  const { rerender } = render(
    <TextStreamContainer
      history={basicHistory}
      isLoading={false}
      apiError={null}
      ContentRendererSlot={Renderer}
      EditorDialogSlot={Editor}
      onOperationSuccess={onSuccess}
      onOperationFailure={onFailure}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open YAML' }));
  expect(screen.getByRole('dialog', { name: 'YAML editor' })).toBeTruthy();
  expect(screen.getByText('Apply Pod')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Succeed' }));
  fireEvent.click(screen.getByRole('button', { name: 'Fail' }));
  expect(onSuccess).toHaveBeenCalledWith({ applied: true });
  expect(onFailure).toHaveBeenCalledWith(expect.any(Error), 'apply', { kind: 'Pod' });
  fireEvent.click(screen.getByRole('button', { name: 'Close editor' }));

  const onYamlAction = vi.fn();
  rerender(
    <TextStreamContainer
      history={basicHistory}
      isLoading={false}
      apiError={null}
      ContentRendererSlot={Renderer}
      EditorDialogSlot={Editor}
      onYamlAction={onYamlAction}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open YAML' }));
  expect(onYamlAction).toHaveBeenCalledWith('kind: Pod', 'Apply Pod', 'Pod', false, undefined);
  expect(screen.queryByRole('dialog', { name: 'YAML editor' })).toBeNull();
});

it('renders loading, API errors, live steps, and suppresses duplicate progress', () => {
  const { rerender } = render(<TextStreamContainer history={[]} isLoading apiError={null} />);
  expect(screen.getByRole('status').textContent).toContain('Processing your request...');
  rerender(<TextStreamContainer history={[]} isLoading={false} apiError="provider unavailable" />);
  expect(screen.getByRole('alert').textContent).toContain('provider unavailable');
  rerender(
    <TextStreamContainer
      history={basicHistory}
      isLoading
      apiError="hidden while history exists"
      agentThinkingSteps={liveThinkingSteps}
    />
  );
  expect(screen.queryByText('Processing your request...')).toBeNull();
  expect(screen.getByText('Live steps: 1')).toBeTruthy();
  expect(screen.queryByText('hidden while history exists')).toBeNull();
});

it('renders message thinking blocks and waits for the final answer', () => {
  const history: ConversationMessage[] = [
    {
      role: 'assistant',
      content: 'intermediate answer',
      agentThinkingSteps: [{ id: 'a', content: 'Calling tool', type: 'tool-start', timestamp: 1 }],
      agentThinkingDone: false,
    },
  ];
  const { rerender } = render(
    <TextStreamContainer
      history={history}
      isLoading
      apiError={null}
      ContentRendererSlot={Renderer}
    />
  );
  expect(screen.getByText('Thinking block: 1, active: true')).toBeTruthy();
  expect(screen.queryByText('intermediate answer')).toBeNull();
  rerender(
    <TextStreamContainer
      history={[{ ...history[0], agentThinkingDone: true }]}
      isLoading={false}
      apiError={null}
      ContentRendererSlot={Renderer}
    />
  );
  expect(screen.getByText('intermediate answer')).toBeTruthy();
});

it('renders content normally when history steps contain only intermediate text', () => {
  renderStream({
    history: [
      {
        role: 'assistant',
        content: 'visible answer',
        agentThinkingSteps: [
          { id: 'text', content: 'draft', type: 'intermediate-text', timestamp: 1 },
        ],
      },
    ],
  });
  expect(screen.getByText('visible answer')).toBeTruthy();
  expect(screen.queryByText(/Thinking block/)).toBeNull();
});

it('renders tool confirmations and successful assistant content', () => {
  const history: ConversationMessage[] = [
    {
      role: 'assistant',
      content: '',
      toolConfirmation: {
        tools: [],
        onApprove: vi.fn(),
        onDeny: vi.fn(),
      },
    },
    { role: 'assistant', content: 'completed', success: true },
  ];
  renderStream({ history });
  expect(screen.getByText('Confirm tools: 0')).toBeTruthy();
  expect(screen.getByText('completed')).toBeTruthy();
  expect(screen.getByText('Success')).toBeTruthy();
});

it('positions a single response around the latest user message', () => {
  vi.useFakeTimers();
  const scrollTo = vi.fn();
  const { container, rerender } = render(
    <TextStreamContainer
      history={[{ role: 'user', content: 'question', requestId: 'q' }]}
      isLoading={false}
      apiError={null}
      ContentRendererSlot={Renderer}
    />
  );
  const log = screen.getByRole('log', { name: 'Conversation messages' });
  Object.defineProperties(log, {
    scrollHeight: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 200 },
    scrollTop: { configurable: true, writable: true, value: 700 },
    scrollTo: { configurable: true, value: scrollTo },
  });
  const userMessage = container.querySelector('[data-message-index="0"]');
  if (!(userMessage instanceof HTMLElement)) throw new Error('User message was not rendered');
  userMessage.getBoundingClientRect = () => ({
    x: 0,
    y: 20,
    width: 100,
    height: 100,
    top: 20,
    right: 100,
    bottom: 120,
    left: 0,
    toJSON: () => ({}),
  });
  log.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    width: 300,
    height: 200,
    top: 0,
    right: 300,
    bottom: 200,
    left: 0,
    toJSON: () => ({}),
  });
  rerender(
    <TextStreamContainer
      history={[
        { role: 'user', content: 'question', requestId: 'q' },
        { role: 'assistant', content: 'answer', requestId: 'a' },
      ]}
      isLoading={false}
      apiError={null}
      ContentRendererSlot={Renderer}
    />
  );
  vi.runOnlyPendingTimers();
  expect(scrollTo).toHaveBeenCalledWith({ top: 720, behavior: 'smooth' });

  userMessage.getBoundingClientRect = () => ({
    x: 0,
    y: 20,
    width: 100,
    height: 400,
    top: 20,
    right: 100,
    bottom: 420,
    left: 0,
    toJSON: () => ({}),
  });
  rerender(
    <TextStreamContainer
      history={[
        { role: 'user', content: 'question', requestId: 'q' },
        { role: 'assistant', content: 'updated answer', requestId: 'a2' },
      ]}
      isLoading
      apiError={null}
      ContentRendererSlot={Renderer}
    />
  );
  vi.runOnlyPendingTimers();
  expect(scrollTo).toHaveBeenCalledWith({ top: 920, behavior: 'smooth' });
});

it('positions multiple responses at the latest message and falls back without users', () => {
  vi.useFakeTimers();
  const scrollTo = vi.fn();
  const history: ConversationMessage[] = [
    { role: 'user', content: 'question', requestId: 'q' },
    { role: 'assistant', content: 'first', requestId: 'a1' },
    { role: 'assistant', content: 'second', requestId: 'a2' },
  ];
  const { container, rerender } = render(
    <TextStreamContainer
      history={history}
      isLoading={false}
      apiError={null}
      ContentRendererSlot={Renderer}
    />
  );
  const log = screen.getByRole('log', { name: 'Conversation messages' });
  Object.defineProperties(log, {
    scrollHeight: { configurable: true, value: 900 },
    clientHeight: { configurable: true, value: 200 },
    scrollTop: { configurable: true, writable: true, value: 650 },
    scrollTo: { configurable: true, value: scrollTo },
  });
  log.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    width: 300,
    height: 200,
    top: 0,
    right: 300,
    bottom: 200,
    left: 0,
    toJSON: () => ({}),
  });
  const last = container.querySelector('[data-message-index="2"]');
  if (!(last instanceof HTMLElement)) throw new Error('Last message was not rendered');
  last.getBoundingClientRect = () => ({
    x: 0,
    y: 50,
    width: 100,
    height: 100,
    top: 50,
    right: 100,
    bottom: 150,
    left: 0,
    toJSON: () => ({}),
  });
  rerender(
    <TextStreamContainer
      history={[...history]}
      isLoading
      apiError={null}
      ContentRendererSlot={Renderer}
    />
  );
  vi.runOnlyPendingTimers();
  expect(scrollTo).toHaveBeenCalledWith({ top: 700, behavior: 'smooth' });

  rerender(
    <TextStreamContainer
      history={[{ role: 'assistant', content: 'only assistant' }]}
      isLoading
      apiError={null}
      ContentRendererSlot={Renderer}
    />
  );
  vi.runOnlyPendingTimers();
  expect(log.scrollTop).toBe(900);
});

it('forwards prompt width to content renderers', () => {
  renderStream({ promptWidth: '36rem' });
  const rendered = screen.getByText(/You can list pods/).closest('[data-width]');
  expect(rendered?.getAttribute('data-width')).toBe('36rem');
});

it('shows and operates the scroll-to-bottom control when the user scrolls away', async () => {
  vi.useFakeTimers();
  const scrollTo = vi.fn();
  renderStream();
  const log = screen.getByRole('log', { name: 'Conversation messages' });
  Object.defineProperties(log, {
    scrollHeight: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 200 },
    scrollTop: { configurable: true, writable: true, value: 0 },
    scrollTo: { configurable: true, value: scrollTo },
  });
  fireEvent.scroll(log);
  const button = screen.getByRole('button', { name: 'scroll to bottom' });
  fireEvent.click(button);
  expect(screen.queryByRole('button', { name: 'scroll to bottom' })).toBeNull();
  expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: 'smooth' });
  vi.runOnlyPendingTimers();
});

it('does not reposition users who scrolled away when history updates', () => {
  vi.useFakeTimers();
  const scrollTo = vi.fn();
  const props = {
    isLoading: false,
    apiError: null,
    ContentRendererSlot: Renderer,
  };
  const { rerender } = render(<TextStreamContainer {...props} history={basicHistory} />);
  const log = screen.getByRole('log', { name: 'Conversation messages' });
  Object.defineProperties(log, {
    scrollHeight: { configurable: true, value: 1200 },
    clientHeight: { configurable: true, value: 200 },
    scrollTop: { configurable: true, writable: true, value: 100 },
    scrollTo: { configurable: true, value: scrollTo },
  });
  fireEvent.scroll(log);
  rerender(
    <TextStreamContainer
      {...props}
      history={[
        ...basicHistory,
        { role: 'assistant', content: 'new streamed content', requestId: 'streamed' },
      ]}
    />
  );
  vi.runOnlyPendingTimers();
  expect(scrollTo).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'scroll to bottom' })).toBeTruthy();
});

it('keeps following a tall append when the user was previously at the bottom', () => {
  vi.useFakeTimers();
  const scrollTo = vi.fn();
  const props = {
    isLoading: false,
    apiError: null,
    ContentRendererSlot: Renderer,
  };
  const { container, rerender } = render(<TextStreamContainer {...props} history={basicHistory} />);
  const log = screen.getByRole('log', { name: 'Conversation messages' });
  Object.defineProperties(log, {
    scrollHeight: { configurable: true, value: 400 },
    clientHeight: { configurable: true, value: 200 },
    scrollTop: { configurable: true, writable: true, value: 200 },
    scrollTo: { configurable: true, value: scrollTo },
  });
  fireEvent.scroll(log);
  Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 1000 });
  rerender(
    <TextStreamContainer
      {...props}
      history={[
        ...basicHistory,
        { role: 'assistant', content: 'large streamed response', requestId: 'large' },
      ]}
    />
  );
  log.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    width: 300,
    height: 200,
    top: 0,
    right: 300,
    bottom: 200,
    left: 0,
    toJSON: () => ({}),
  });
  const last = container.querySelector('[data-message-index="2"]');
  if (!(last instanceof HTMLElement)) throw new Error('Appended message was not rendered');
  last.getBoundingClientRect = () => ({
    x: 0,
    y: 700,
    width: 300,
    height: 300,
    top: 700,
    right: 300,
    bottom: 1000,
    left: 0,
    toJSON: () => ({}),
  });
  vi.runOnlyPendingTimers();
  expect(scrollTo).toHaveBeenCalledWith({ top: 900, behavior: 'smooth' });
});

it('recognizes a new user message when conversations have equal user counts', () => {
  vi.useFakeTimers();
  const scrollTo = vi.fn();
  const props = {
    isLoading: false,
    apiError: null,
    ContentRendererSlot: Renderer,
  };
  const { container, rerender } = render(
    <TextStreamContainer
      {...props}
      history={[{ role: 'user', content: 'first conversation', requestId: 'first' }]}
    />
  );
  const log = screen.getByRole('log', { name: 'Conversation messages' });
  Object.defineProperties(log, {
    scrollHeight: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 200 },
    scrollTop: { configurable: true, writable: true, value: 100 },
    scrollTo: { configurable: true, value: scrollTo },
  });
  log.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    width: 300,
    height: 200,
    top: 0,
    right: 300,
    bottom: 200,
    left: 0,
    toJSON: () => ({}),
  });
  vi.runOnlyPendingTimers();
  scrollTo.mockClear();
  rerender(
    <TextStreamContainer
      {...props}
      history={[{ role: 'user', content: 'second conversation', requestId: 'second' }]}
    />
  );
  const userMessage = container.querySelector('[data-message-index="0"]');
  if (!(userMessage instanceof HTMLElement)) throw new Error('User message was not rendered');
  userMessage.getBoundingClientRect = () => ({
    x: 0,
    y: 20,
    width: 300,
    height: 80,
    top: 20,
    right: 300,
    bottom: 100,
    left: 0,
    toJSON: () => ({}),
  });
  vi.runOnlyPendingTimers();
  expect(scrollTo).toHaveBeenCalledWith({ top: 120, behavior: 'smooth' });
});

it('ignores programmatic scroll events while following streamed appends', () => {
  vi.useFakeTimers();
  const scrollTo = vi.fn();
  const props = {
    isLoading: false,
    apiError: null,
    ContentRendererSlot: Renderer,
  };
  const { container, rerender } = render(<TextStreamContainer {...props} history={basicHistory} />);
  const log = screen.getByRole('log', { name: 'Conversation messages' });
  Object.defineProperties(log, {
    scrollHeight: { configurable: true, value: 600 },
    clientHeight: { configurable: true, value: 200 },
    scrollTop: { configurable: true, writable: true, value: 400 },
    scrollTo: { configurable: true, value: scrollTo },
  });
  const firstAppend = [...basicHistory, { role: 'assistant', content: 'first append' }];
  rerender(<TextStreamContainer {...props} history={firstAppend} />);
  vi.runOnlyPendingTimers();
  fireEvent.scroll(log);
  scrollTo.mockClear();
  Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 1000 });
  rerender(
    <TextStreamContainer
      {...props}
      history={[...firstAppend, { role: 'assistant', content: 'second append' }]}
    />
  );
  const last = container.querySelector('[data-message-index="3"]');
  if (!(last instanceof HTMLElement)) throw new Error('Second append was not rendered');
  last.getBoundingClientRect = () => ({
    x: 0,
    y: 700,
    width: 300,
    height: 200,
    top: 700,
    right: 300,
    bottom: 900,
    left: 0,
    toJSON: () => ({}),
  });
  log.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    width: 300,
    height: 200,
    top: 0,
    right: 300,
    bottom: 200,
    left: 0,
    toJSON: () => ({}),
  });
  vi.runOnlyPendingTimers();
  expect(scrollTo).toHaveBeenCalledWith({ top: 1100, behavior: 'smooth' });
});

it('schedules one reposition when history appends while loading remains active', () => {
  vi.useFakeTimers();
  const scrollTo = vi.fn();
  const props = {
    isLoading: true,
    apiError: null,
    ContentRendererSlot: Renderer,
  };
  const { container, rerender } = render(<TextStreamContainer {...props} history={basicHistory} />);
  const log = screen.getByRole('log', { name: 'Conversation messages' });
  Object.defineProperties(log, {
    scrollHeight: { configurable: true, value: 800 },
    clientHeight: { configurable: true, value: 200 },
    scrollTop: { configurable: true, writable: true, value: 600 },
    scrollTo: { configurable: true, value: scrollTo },
  });
  log.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    width: 300,
    height: 200,
    top: 0,
    right: 300,
    bottom: 200,
    left: 0,
    toJSON: () => ({}),
  });
  vi.runOnlyPendingTimers();
  scrollTo.mockClear();
  rerender(
    <TextStreamContainer
      {...props}
      history={[...basicHistory, { role: 'assistant', content: 'streamed append' }]}
    />
  );
  const last = container.querySelector('[data-message-index="2"]');
  if (!(last instanceof HTMLElement)) throw new Error('Streamed append was not rendered');
  last.getBoundingClientRect = () => ({
    x: 0,
    y: 400,
    width: 300,
    height: 100,
    top: 400,
    right: 300,
    bottom: 500,
    left: 0,
    toJSON: () => ({}),
  });
  vi.runOnlyPendingTimers();
  expect(scrollTo).toHaveBeenCalledTimes(1);
});

it('default editor reports edited content as a successful save', async () => {
  const onSuccess = vi.fn();
  render(
    <TextStreamContainer
      history={basicHistory}
      isLoading={false}
      apiError={null}
      ContentRendererSlot={Renderer}
      onOperationSuccess={onSuccess}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open YAML' }));
  const editor = screen.getByRole('textbox', { name: 'Content to edit' });
  fireEvent.change(editor, { target: { value: 'kind: Service' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSuccess).toHaveBeenCalledWith({ content: 'kind: Service' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('hides messages flagged with isModelOnly from rendering', () => {
  const historyWithModelOnly: ConversationMessage[] = [
    { role: 'user', content: 'What are the logs?' },
    { role: 'tool', content: 'model only log tail', isModelOnly: true },
  ];
  render(
    <TextStreamContainer
      history={historyWithModelOnly}
      isLoading={false}
      apiError={null}
      ContentRendererSlot={Renderer}
      EditorDialogSlot={Editor}
    />
  );
  expect(screen.queryByText('model only log tail')).toBeNull();
  expect(screen.getByText('What are the logs?')).toBeTruthy();
});
