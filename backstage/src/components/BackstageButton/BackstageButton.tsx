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

import { useCluster } from '@kinvolk/headlamp-plugin/lib/k8s';
import { useEffect, useState } from 'react';
import { getConfigStore } from '../../utils';
import { BackstageButtonPure, BackstageButtonPureProps } from './BackstageButtonPure';

/**
 * BackstageButton component
 *
 * This component renders a button that links to a Backstage page for a specific Kubernetes resource.
 * It handles different behaviors based on whether it's rendered inside an iframe or not.
 *
 * @component
 */

interface BackstageButtonProps {
  kubernetesId: string;
  namespace: string;
}

export function BackstageButton({ kubernetesId, namespace }: BackstageButtonProps) {
  const cluster = useCluster();
  const [backstageUrl, setBackstageUrl] = useState('');

  const configStore = getConfigStore();
  const useConfig = configStore.useConfig();
  const conf = useConfig();

  useEffect(() => {
    setBackstageUrl(conf?.[cluster]?.backstageUrl || '');
  }, [conf, cluster]);

  const isInIframe = window.self !== window.top;

  const handleIframeMessage = (message: { action: string; redirectPath: string }) => {
    window.parent.postMessage(message, '*');
  };

  const pureProps: BackstageButtonPureProps = {
    kubernetesId,
    namespace,
    backstageUrl,
    isInIframe,
    onIframeMessage: handleIframeMessage,
  };

  return <BackstageButtonPure {...pureProps} />;
}
