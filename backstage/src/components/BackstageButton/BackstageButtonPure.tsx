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

import { Icon } from '@iconify/react';
import { IconButton, Tooltip } from '@mui/material';
import React from 'react';
import { isValidBackstageBaseUrl } from '../../utils';

/**
 * Props for the BackstageButtonPure component.
 * @interface BackstageButtonPureProps
 * @property {string} kubernetesId - The Kubernetes ID of the resource.
 * @property {string} namespace - The namespace of the Kubernetes resource.
 * @property {string} backstageUrl - The base URL of the Backstage instance.
 * @property {boolean} isInIframe - Indicates whether the component is rendered inside an iframe.
 * @property {function} [onIframeMessage] - Callback function to handle iframe messages. It takes a message of any type as an argument.
 */
export interface BackstageButtonPureProps {
  kubernetesId: string;
  namespace: string;
  backstageUrl: string;
  isInIframe: boolean;
  onIframeMessage?: (message: { action: string; redirectPath: string }) => void;
}

/**
 * BackstageButtonPure component
 *
 * This component renders a button that links to a Backstage page for a specific Kubernetes resource.
 * It handles different behaviors based on whether it's rendered inside an iframe or not.
 *
 * @component
 */
export function BackstageButtonPure({
  kubernetesId,
  namespace,
  backstageUrl,
  isInIframe,
  onIframeMessage = () => {},
}: BackstageButtonPureProps) {
  const handleClick = (event: React.MouseEvent) => {
    event.preventDefault();

    const redirectPath = `/catalog/${namespace}/component/${kubernetesId}`;
    if (isInIframe) {
      onIframeMessage({
        action: 'open-with-backstage',
        redirectPath,
      });
    } else {
      if (!isValidBackstageBaseUrl(backstageUrl)) {
        return;
      }
      const redirectUrl = new URL(backstageUrl);
      redirectUrl.pathname = redirectUrl.pathname.replace(/\/$/, '') + redirectPath;
      window.open(redirectUrl.toString(), '_blank');
    }
  };

  // If we are not running in Backstage + the Backstage URL is not set up, then we
  // do not display the button at all.
  if (!isInIframe && (!backstageUrl || !isValidBackstageBaseUrl(backstageUrl))) {
    return null;
  }

  return (
    <Tooltip title="View in Backstage">
      <IconButton
        onClick={handleClick}
        aria-label="View in Backstage"
        aria-haspopup="true"
        size="large"
      >
        <Icon icon="simple-icons:backstage" width="20" />
      </IconButton>
    </Tooltip>
  );
}
