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
 * Headlamp-specific TextStreamContainer wrapper.
 *
 * Thin wrapper around the framework-agnostic TextStreamContainer from ai-ui
 * that injects headlamp's ContentRenderer (with K8s link resolution) and
 * EditorDialog (with cluster apply support).
 */

import TextStreamContainerBase, {
  type TextStreamContainerProps,
} from '@headlamp-k8s/ai-ui/components/chat/TextStreamContainer';
import React from 'react';
import ContentRenderer from './ContentRenderer';
import EditorDialog from './editordialog';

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
}: Omit<TextStreamContainerProps, 'ContentRendererSlot' | 'EditorDialogSlot'>) {
  return (
    <TextStreamContainerBase
      beforeMessages={beforeMessages}
      history={history}
      isLoading={isLoading}
      apiError={apiError}
      onOperationSuccess={onOperationSuccess}
      onOperationFailure={onOperationFailure}
      onYamlAction={onYamlAction}
      onRetryTool={onRetryTool}
      promptWidth={promptWidth}
      agentThinkingSteps={agentThinkingSteps}
      ContentRendererSlot={ContentRenderer}
      EditorDialogSlot={EditorDialog}
    />
  );
});

export default TextStreamContainer;
