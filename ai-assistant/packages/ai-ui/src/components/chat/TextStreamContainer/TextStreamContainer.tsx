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

/**
 * Chat message stream container component.
 *
 * Renders chat message history with auto-scrolling, content rendering,
 * thinking steps, tool confirmations, and an optional YAML editor dialog.
 *
 * Framework-agnostic: depends only on MUI and ai-ui/ai-common modules.
 * `ContentRendererSlot` and `EditorDialogSlot` props allow the host
 * application to inject platform-specific implementations (e.g. headlamp's
 * ContentRenderer with K8s link resolution, or headlamp's EditorDialog
 * with cluster apply support).
 */

import type { AgentThinkingStep } from '@headlamp-k8s/ai-common/agents/types';
import { getMessageTargetCluster } from '@headlamp-k8s/ai-common/conversation/history';
import type { ConversationMessage } from '@headlamp-k8s/ai-common/conversation/types';
import type { ArgumentMap } from '@headlamp-k8s/ai-common/mcp/tools/types';
import { Icon } from '@iconify/react';
import { Alert, Box, CircularProgress, Fab, Typography } from '@mui/material';
import { useMediaQuery, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConversationScrollContext } from '../../../contexts/ConversationScrollContext';
import AgentThinkingSteps from '../../agent/AgentThinkingSteps/AgentThinkingSteps';
import AgentThinkingBlock from '../../assistant/AgentThinkingBlock/AgentThinkingBlock';
import InlineToolConfirmation from '../../common/InlineToolConfirmation/InlineToolConfirmation';
import {
  DefaultContentRenderer,
  DefaultEditorDialog,
} from '../../defaults/DefaultSlots/DefaultSlots';

/** Props for the EditorDialog slot component. */
export interface EditorDialogSlotProps {
  /** Whether the editor is visible. */
  open: boolean;
  /** Closes the editor without applying further changes. */
  onClose: () => void;
  /** YAML text presented for review or editing. */
  yamlContent: string;
  /** Dialog heading describing the requested operation. */
  title: string;
  /** Kubernetes resource kind associated with the YAML. */
  resourceType?: string;
  /** Whether the requested operation deletes rather than applies a resource. */
  isDelete?: boolean;
  /** Captured request target; null prevents falling back to an unrelated route. */
  targetCluster?: string | null;
  /** Reports a successful editor operation to the host. */
  onSuccess?: (response: unknown) => void;
  /** Reports a failed editor operation and optional resource details. */
  onFailure?: (error: unknown, operationType: string, resourceInfo?: unknown) => void;
}

/** Props for the ContentRenderer slot component. */
export interface ContentRendererSlotProps {
  /** Message content to render. */
  content: string;
  /** Opens or delegates an action for detected Kubernetes YAML. */
  onYamlDetected?: (yaml: string, resourceType: string) => void;
  /** Retries a failed tool call with validated arguments. */
  onRetryTool?: (toolName: string, args: ArgumentMap) => void;
  /** Optional CSS width forwarded to the renderer. */
  promptWidth?: string;
}

/** Props for the TextStreamContainer component. */
export interface TextStreamContainerProps {
  /** Host content sharing the conversation's scroll area, such as diagnosis results. */
  beforeMessages?: React.ReactNode;
  /** Conversation messages displayed in chronological order. */
  history: ConversationMessage[];
  /** Whether an assistant request is currently processing. */
  isLoading: boolean;
  /** Provider-level error shown when no conversation history exists. */
  apiError: string | null;
  /** Receives successful YAML editor operation results. */
  onOperationSuccess?: (response: unknown) => void;
  /** Receives failed YAML editor operation details. */
  onOperationFailure?: (error: unknown, operationType: string, resourceInfo?: unknown) => void;
  /** Delegates YAML actions instead of opening the default editor. */
  onYamlAction?: (
    yaml: string,
    title: string,
    resourceType: string,
    isDelete: boolean,
    targetCluster?: string | null
  ) => void;
  /** Retries a failed tool call from rendered assistant content. */
  onRetryTool?: (toolName: string, args: ArgumentMap) => void;
  /** Optional CSS width forwarded to message content renderers. */
  promptWidth?: string;
  /** Live thinking steps streamed from the agent during processing. */
  agentThinkingSteps?: AgentThinkingStep[];
  /**
   * Component to render message content (markdown, YAML, JSON, etc.).
   * Defaults to a plain-text fallback renderer.
   */
  ContentRendererSlot?: React.ComponentType<ContentRendererSlotProps>;
  /**
   * Component to render the YAML editor dialog.
   * Defaults to a simple textarea-based MUI dialog.
   */
  EditorDialogSlot?: React.ComponentType<EditorDialogSlotProps>;
}

/**
 * Default MUI editor dialog adapter.
 *
 * Wraps the DefaultEditorDialog (textarea-based) to match the
 * EditorDialogSlotProps interface expected by TextStreamContainer.
 */
function DefaultEditorDialogAdapter({
  open,
  onClose,
  yamlContent,
  title,
  onSuccess,
}: EditorDialogSlotProps) {
  return (
    <DefaultEditorDialog
      item={yamlContent}
      open={open}
      onClose={onClose}
      setOpen={() => undefined}
      title={title}
      onSave={content => {
        onSuccess?.({ content });
        onClose();
      }}
    />
  );
}

function scrollElementTo(element: HTMLElement, top: number, behavior: ScrollBehavior): void {
  if (typeof element.scrollTo === 'function') {
    element.scrollTo({ top, behavior });
  } else {
    element.scrollTop = top;
  }
}

function ContextualContentRenderer({
  targetCluster,
  onYamlDetected,
  ContentRendererSlot,
  ...props
}: Omit<ContentRendererSlotProps, 'onYamlDetected'> & {
  targetCluster: string | null | undefined;
  onYamlDetected: (yaml: string, resourceType: string, cluster?: string | null) => void;
  ContentRendererSlot: React.ComponentType<ContentRendererSlotProps>;
}) {
  const actionRef = useRef({ targetCluster, onYamlDetected });
  actionRef.current = { targetCluster, onYamlDetected };
  const handleYamlDetected = useCallback((yaml: string, resourceType: string) => {
    actionRef.current.onYamlDetected(yaml, resourceType, actionRef.current.targetCluster);
  }, []);
  return <ContentRendererSlot {...props} onYamlDetected={handleYamlDetected} />;
}

const TextStreamContainer = React.memo(function TextStreamContainer({
  beforeMessages,
  history,
  isLoading,
  apiError,
  onOperationSuccess,
  onOperationFailure,
  onYamlAction,
  onRetryTool,
  promptWidth,
  agentThinkingSteps,
  ContentRendererSlot = DefaultContentRenderer,
  EditorDialogSlot = DefaultEditorDialogAdapter,
}: TextStreamContainerProps) {
  const { t } = useTranslation();
  const [showEditor, setShowEditor] = useState(false);
  const [editorContent, setEditorContent] = useState('');
  const [editorTitle, setEditorTitle] = useState('');
  const [resourceType, setResourceType] = useState('');
  const [isDelete, setIsDelete] = useState(false);
  const [editorCluster, setEditorCluster] = useState<string | null | undefined>();
  const theme = useTheme();
  const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const scrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';
  // Refs for controlling auto-scrolling
  const lastMessageRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const wasNearBottomRef = useRef(true);
  const userScrollVersionRef = useRef(0);
  const programmaticScrollRef = useRef(false);
  const programmaticScrollTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  // State to track if user has scrolled up
  const [showScrollButton, setShowScrollButton] = useState<boolean>(false);
  // Track the last user message count for detecting new user messages
  const lastUserMessageKeyRef = useRef<string>();
  const previousIsLoadingRef = useRef(false);

  const markProgrammaticScroll = useCallback(() => {
    programmaticScrollRef.current = true;
    if (programmaticScrollTimeoutRef.current) {
      clearTimeout(programmaticScrollTimeoutRef.current);
    }
    programmaticScrollTimeoutRef.current = setTimeout(() => {
      programmaticScrollRef.current = false;
    }, 250);
  }, []);

  useEffect(
    () => () => {
      if (programmaticScrollTimeoutRef.current) {
        clearTimeout(programmaticScrollTimeoutRef.current);
      }
    },
    []
  );

  // Check if user is near bottom for auto-scrolling
  const isNearBottom = useCallback(() => {
    if (!containerRef.current) return true;

    const container = containerRef.current;
    const threshold = 100; // pixels from bottom to trigger auto-scroll
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;

    return distanceFromBottom <= threshold;
  }, []);

  const suspendFollowing = useCallback(() => {
    userScrollVersionRef.current++;
    wasNearBottomRef.current = false;
    setShowScrollButton(true);
  }, []);

  const scrollToBottom = useCallback(() => {
    userScrollVersionRef.current++;
    wasNearBottomRef.current = true;
    markProgrammaticScroll();
    if (containerRef.current) {
      scrollElementTo(containerRef.current, containerRef.current.scrollHeight, scrollBehavior);
      setShowScrollButton(false);
    }
  }, [markProgrammaticScroll, scrollBehavior]);

  const scrollToShowNewMessage = useCallback(() => {
    if (containerRef.current && history.length > 0) {
      const container = containerRef.current;

      // Find the most recent user message
      let lastUserMessageIndex = -1;
      for (let i = history.length - 1; i >= 0; i--) {
        if (history[i].role === 'user') {
          lastUserMessageIndex = i;
          break;
        }
      }

      if (lastUserMessageIndex >= 0) {
        // Count non-user messages after the last user message
        const nonUserMessagesAfterUser = history.length - 1 - lastUserMessageIndex;

        if (nonUserMessagesAfterUser <= 1) {
          // Keep the latest user message visible while its response begins.
          const messageElements = container.querySelectorAll('[data-message-index]');
          const userMessageElement = Array.from(messageElements).find(
            el => el.getAttribute('data-message-index') === lastUserMessageIndex.toString()
          );

          if (userMessageElement instanceof HTMLElement) {
            // Get the position of the user message relative to the container
            const messageRect = userMessageElement.getBoundingClientRect();
            const containerRect = container.getBoundingClientRect();
            const messageTop = messageRect.top - containerRect.top + container.scrollTop;

            // Check if the user message is larger than the viewport
            const containerHeight = containerRect.height;
            const messageHeight = messageRect.height;

            if (messageHeight > containerHeight) {
              // If user message is larger than viewport, show the bottom of it
              const targetScrollPosition = messageTop + messageHeight - containerHeight;
              markProgrammaticScroll();
              scrollElementTo(container, Math.max(0, targetScrollPosition), scrollBehavior);
            } else {
              // Show the user message at the top of the viewport
              markProgrammaticScroll();
              scrollElementTo(container, Math.max(0, messageTop), scrollBehavior);
            }
          }
        } else {
          // Multiple non-user messages after user - show half of the last message
          if (lastMessageRef.current) {
            const lastMessageElement = lastMessageRef.current;
            const messageRect = lastMessageElement.getBoundingClientRect();
            const containerRect = container.getBoundingClientRect();
            const messageTop = messageRect.top - containerRect.top + container.scrollTop;

            // Scroll to show half of the last message
            markProgrammaticScroll();
            scrollElementTo(container, messageTop, scrollBehavior);
          }
        }
      } else {
        // Fallback: scroll to bottom if no user message found
        container.scrollTop = container.scrollHeight;
      }
    }
  }, [history, markProgrammaticScroll, scrollBehavior]);

  // Handle container scroll event
  const handleScroll = useCallback(() => {
    if (containerRef.current) {
      if (programmaticScrollRef.current) {
        markProgrammaticScroll();
        return;
      }
      const nearBottom = isNearBottom();
      userScrollVersionRef.current++;
      wasNearBottomRef.current = nearBottom;
      setShowScrollButton(!nearBottom);
    }
  }, [isNearBottom, markProgrammaticScroll]);

  // Scroll to latest message when new messages appear, but only if already near bottom
  useEffect(() => {
    const timeouts: ReturnType<typeof setTimeout>[] = [];
    const scrollVersion = userScrollVersionRef.current;
    let latestUserIndex = -1;
    for (let index = history.length - 1; index >= 0; index--) {
      if (history[index].role === 'user') {
        latestUserIndex = index;
        break;
      }
    }
    const latestUserMessage = latestUserIndex >= 0 ? history[latestUserIndex] : undefined;
    const latestUserMessageKey = latestUserMessage
      ? latestUserMessage.requestId ?? `${latestUserIndex}:${String(latestUserMessage.content)}`
      : undefined;
    const hasNewUserMessage =
      latestUserMessageKey !== undefined && latestUserMessageKey !== lastUserMessageKeyRef.current;
    lastUserMessageKeyRef.current = latestUserMessageKey;

    if (hasNewUserMessage) {
      // Keep the newly submitted user message visible at the top of the log.
      timeouts.push(
        setTimeout(() => {
          if (scrollVersion === userScrollVersionRef.current) scrollToShowNewMessage();
        }, 100)
      );
    } else if (wasNearBottomRef.current) {
      // For non-user messages when near bottom, scroll to show at least 60% of new message
      timeouts.push(
        setTimeout(() => {
          if (scrollVersion === userScrollVersionRef.current) scrollToShowNewMessage();
        }, 100)
      );
    } else if (history.length > 0) {
      // If not at bottom, show the scroll button
      setShowScrollButton(true);
    }
    return () => timeouts.forEach(clearTimeout);
  }, [history, scrollToShowNewMessage]);

  // Auto-scroll only when loading starts (not when it finishes)
  useEffect(() => {
    const loadingStarted = isLoading && !previousIsLoadingRef.current;
    previousIsLoadingRef.current = isLoading;
    if (loadingStarted && wasNearBottomRef.current) {
      // Small delay to ensure content has rendered
      const scrollVersion = userScrollVersionRef.current;
      const timeout = setTimeout(() => {
        if (scrollVersion === userScrollVersionRef.current) scrollToShowNewMessage();
      }, 100);
      return () => clearTimeout(timeout);
    }
  }, [isLoading, scrollToShowNewMessage]);
  const contentFilterErrors = history.some(
    prompt => prompt.role === 'assistant' && prompt.contentFilterError
  );

  const handleYamlDetected = useCallback(
    (yaml: string, detectedResourceType: string, targetCluster?: string | null) => {
      setEditorContent(yaml);
      setEditorTitle(t('Apply {{resourceType}}', { resourceType: detectedResourceType }));
      setResourceType(detectedResourceType);
      setIsDelete(false);
      setEditorCluster(targetCluster);
      setShowEditor(true);
    },
    [t]
  );

  // Memoize the onYamlDetected callback to prevent ContentRenderer from re-rendering
  const memoizedOnYamlDetected = useCallback(
    (yaml: string, resourceType: string, targetCluster?: string | null) => {
      if (onYamlAction) {
        onYamlAction(
          yaml,
          t('Apply {{resourceType}}', { resourceType }),
          resourceType,
          false,
          targetCluster
        );
      } else {
        handleYamlDetected(yaml, resourceType, targetCluster);
      }
    },
    [onYamlAction, handleYamlDetected, t]
  );

  const renderMessage = useCallback(
    (prompt: ConversationMessage, index: number) => {
      if (
        prompt.role === 'system' ||
        prompt.isModelOnly ||
        (prompt.role === 'tool' && prompt.alreadyDisplayed) ||
        (prompt.role === 'tool' && typeof prompt.content !== 'string') ||
        // Hide tool responses that have a toolCallId — these are intermediate API data
        // that the LLM will analyze and present as a descriptive response instead.
        // Exception: LOGS_BUTTON entries should still render so the user can view/expand logs.
        (prompt.role === 'tool' &&
          prompt.toolCallId &&
          !(typeof prompt.content === 'string' && prompt.content.includes('LOGS_BUTTON:')))
      ) {
        return null;
      }

      // Extract message from tool response if it's JSON with shouldProcessFollowUp
      let displayContent = prompt.content;
      if (prompt.role === 'tool' && typeof prompt.content === 'string') {
        try {
          const parsed: unknown = JSON.parse(prompt.content);
          if (
            typeof parsed === 'object' &&
            parsed !== null &&
            'shouldProcessFollowUp' in parsed &&
            parsed.shouldProcessFollowUp === true &&
            'message' in parsed &&
            typeof parsed.message === 'string'
          ) {
            // Use the message field for display
            displayContent = parsed.message;
          }
        } catch {
          // Not JSON, use original content
        }
      }

      // Check if this is a content filter error or if the prompt has its own error
      const isContentFilterError = prompt.role === 'assistant' && prompt.contentFilterError;
      const hasError = prompt.error === true;
      const isJsonSuccess = prompt.success;

      if (prompt.content === '' && prompt.role === 'user') return null;
      if (
        prompt.content === '' &&
        prompt.role === 'assistant' &&
        !prompt.agentThinkingSteps?.length &&
        !prompt.toolConfirmation
      )
        return null;

      // Determine if this is an agent message with thinking steps
      // Only show the thinking block if there are tool-related steps (not just plain text)
      const hasThinkingSteps =
        prompt.agentThinkingSteps &&
        prompt.agentThinkingSteps.some(
          step =>
            step.type === 'tool-start' || step.type === 'tool-result' || step.type === 'todo-update'
        );
      const thinkingDone = prompt.agentThinkingDone === true;
      // The final answer is the content, but only show it once thinking is done
      // or if it doesn't look like an intermediate message
      const isFinalAnswer = thinkingDone && prompt.content.trim().length > 0;
      // While still thinking, show the thinking block but not the content
      const showContent = !hasThinkingSteps || isFinalAnswer;
      return (
        <Box
          ref={history.length === index + 1 ? lastMessageRef : null}
          data-message-index={index}
          key={prompt.requestId ?? prompt.toolCallId ?? `${prompt.role}-${index}`}
          sx={{
            mb: 2,
            p: 1.5,
            borderRadius: 1,
            bgcolor:
              prompt.role === 'user'
                ? alpha(theme.palette.primary.main, 0.08)
                : theme.palette.background.paper,
            border: '1px solid',
            borderColor:
              isContentFilterError || hasError
                ? 'error.main'
                : isJsonSuccess
                ? 'success.main'
                : 'divider',
            color: theme.palette.text.primary,
            ml: prompt.role === 'user' ? 3 : 0,
            mr: prompt.role !== 'user' ? 3 : 0,
            // Add width constraints to prevent width expansion while allowing content wrapping
            maxWidth: '100%',
            minWidth: 0, // Allow shrinking
            minHeight: 'auto', // Allow natural height expansion
            height: 'auto', // Allow natural height
            overflowWrap: 'break-word',
            wordWrap: 'break-word',
            wordBreak: 'break-word',
            hyphens: 'auto',
          }}
        >
          <Typography variant="caption" sx={{ display: 'block', mb: 0.5, fontWeight: 'bold' }}>
            {prompt.role === 'user' ? t('You') : t('AI Assistant')}
          </Typography>
          <Box
            sx={{
              maxWidth: '100%',
              minWidth: 0,
              width: '100%', // Ensure full width usage
              overflowWrap: 'break-word',
              wordWrap: 'break-word',
              wordBreak: 'break-word',
              overflowX: 'auto', // Add horizontal scroll as fallback
              overflowY: 'visible', // Allow vertical expansion
            }}
          >
            {isJsonSuccess && (
              <Typography
                component="span"
                variant="caption"
                sx={{ display: 'block', color: 'success.main', mb: 0.5, fontWeight: 'bold' }}
              >
                <Icon aria-hidden icon="mdi:check-circle" width="16px" /> {t('Success')}
              </Typography>
            )}
            {prompt.role === 'user' ? (
              displayContent
            ) : (
              <>
                {/* Agent thinking block */}
                {hasThinkingSteps && (
                  <AgentThinkingBlock
                    steps={prompt.agentThinkingSteps ?? []}
                    isActive={!thinkingDone}
                  />
                )}

                {isContentFilterError || hasError ? (
                  <Alert
                    severity="error"
                    sx={{
                      mb: 1,
                      overflowWrap: 'anywhere',
                      overflowX: 'auto',
                      maxWidth: '100%',
                      wordBreak: 'break-word',
                    }}
                  >
                    {displayContent}
                    {isContentFilterError && (
                      <Typography variant="caption" sx={{ display: 'block', mt: 1 }}>
                        {t(
                          'Tip: Focus your question specifically on Kubernetes administration tasks.'
                        )}
                      </Typography>
                    )}
                  </Alert>
                ) : (
                  <>
                    {/* Check if this is a tool confirmation message */}
                    {prompt.toolConfirmation ? (
                      <InlineToolConfirmation
                        toolCalls={prompt.toolConfirmation.tools}
                        onApprove={prompt.toolConfirmation.onApprove}
                        onDeny={prompt.toolConfirmation.onDeny}
                        loading={prompt.toolConfirmation.loading}
                        userContext={prompt.toolConfirmation?.userContext}
                      />
                    ) : showContent && prompt.content ? (
                      /* Use ContentRenderer for all assistant content */
                      <ContextualContentRenderer
                        ContentRendererSlot={ContentRendererSlot}
                        targetCluster={getMessageTargetCluster(history, index)}
                        content={displayContent || ''}
                        onYamlDetected={memoizedOnYamlDetected}
                        onRetryTool={onRetryTool}
                        promptWidth={promptWidth}
                      />
                    ) : null}
                  </>
                )}
              </>
            )}
          </Box>
        </Box>
      );
    },
    [
      history,
      theme.palette,
      memoizedOnYamlDetected,
      ContentRendererSlot,
      onRetryTool,
      promptWidth,
      t,
    ]
  );

  return (
    <Box
      sx={{
        position: 'relative',
        height: '100%',
        maxWidth: '100%',
        minWidth: 0,
        overflow: 'hidden',
      }}
    >
      <Box
        ref={containerRef}
        onScroll={handleScroll}
        onKeyDown={event => {
          if (event.target !== event.currentTarget || event.altKey || event.metaKey) return;
          if (event.key !== 'Home' && event.key !== 'End') return;
          event.preventDefault();
          userScrollVersionRef.current++;
          const nearBottom =
            event.key === 'End' ||
            event.currentTarget.scrollHeight <= event.currentTarget.clientHeight;
          wasNearBottomRef.current = nearBottom;
          setShowScrollButton(!nearBottom);
          markProgrammaticScroll();
          scrollElementTo(
            event.currentTarget,
            event.key === 'Home' ? 0 : event.currentTarget.scrollHeight,
            scrollBehavior
          );
        }}
        role="log"
        tabIndex={0}
        aria-live="polite"
        aria-label={t('Conversation messages')}
        sx={{
          maxHeight: '100%',
          height: '100%',
          overflowY: 'auto',
          overflowX: 'auto', // Allow horizontal scrolling when needed
          overscrollBehavior: 'contain',
          display: 'flex',
          flexDirection: 'column',
          maxWidth: '100%',
          minWidth: 0,
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.main',
            outlineOffset: -2,
          },
        }}
      >
        {beforeMessages && (
          <Box aria-live="off" sx={{ flexShrink: 0 }}>
            <ConversationScrollContext.Provider value={suspendFollowing}>
              {beforeMessages}
            </ConversationScrollContext.Provider>
          </Box>
        )}
        {apiError && history.length === 0 && (
          <Alert severity="error" sx={{ m: 2 }}>
            {apiError}
          </Alert>
        )}

        {/* Content filter guidance when errors are detected */}
        {contentFilterErrors && (
          <Alert severity="info" sx={{ mb: 2, overflowWrap: 'anywhere' }}>
            <Typography variant="body2">
              {t(
                'Some requests have been blocked by content filters. Please ensure your questions focus only on Kubernetes tasks.'
              )}
            </Typography>
          </Alert>
        )}

        {history.map((prompt, index) => renderMessage(prompt, index))}

        {isLoading &&
          (() => {
            // Hide the loader when an agent thinking block is already showing its own progress
            const last = history[history.length - 1];
            const agentThinking =
              last?.role === 'assistant' &&
              last?.agentThinkingSteps &&
              last.agentThinkingSteps.length > 0 &&
              !last.agentThinkingDone;
            // Also hide when thinking steps are being streamed
            if (agentThinking || (agentThinkingSteps && agentThinkingSteps.length > 0)) return null;
            return (
              <Box
                role="status"
                sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', my: 2 }}
              >
                <CircularProgress aria-hidden size={24} sx={{ mr: 1 }} />
                <Typography>{t('Processing your request...')}</Typography>
              </Box>
            );
          })()}

        {/* Agent thinking steps (streamed in real time) */}
        {agentThinkingSteps && agentThinkingSteps.length > 0 && (
          <AgentThinkingSteps steps={agentThinkingSteps} isRunning={isLoading} />
        )}
      </Box>

      {showScrollButton && (
        <Fab
          color="primary"
          size="small"
          onClick={scrollToBottom}
          sx={{
            position: 'absolute',
            bottom: 16,
            right: 16,
            zIndex: 2,
          }}
          aria-label={t('scroll to bottom')}
        >
          <Icon aria-hidden icon="mdi:chevron-down" width="20px" />
        </Fab>
      )}

      {/* Editor Dialog */}
      <EditorDialogSlot
        open={showEditor}
        onClose={() => setShowEditor(false)}
        yamlContent={editorContent}
        title={editorTitle}
        resourceType={resourceType}
        isDelete={isDelete}
        targetCluster={editorCluster}
        onSuccess={response => {
          if (onOperationSuccess) {
            onOperationSuccess(response);
          }
        }}
        onFailure={(error, operationType, resourceInfo) => {
          if (onOperationFailure) {
            onOperationFailure(error, operationType, resourceInfo);
          }
        }}
      />
    </Box>
  );
});

export default TextStreamContainer;
