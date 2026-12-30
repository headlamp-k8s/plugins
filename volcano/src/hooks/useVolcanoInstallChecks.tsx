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

import { useEffect, useState } from 'react';
import {
  isVolcanoCoreInstalled as checkVolcanoCoreInstallation,
  isVolcanoFlowInstalled as checkVolcanoFlowInstallation,
  isVolcanoTopologyInstalled as checkVolcanoTopologyInstallation,
} from '../volcanoInstallChecks';

export function useVolcanoCoreInstalled() {
  const [isVolcanoCoreInstalled, setIsVolcanoCoreInstalled] = useState<boolean | null>(null);

  useEffect(() => {
    async function checkVolcanoCoreInstalled() {
      const isInstalled = await checkVolcanoCoreInstallation();
      setIsVolcanoCoreInstalled(!!isInstalled);
    }
    checkVolcanoCoreInstalled();
  }, []);

  return {
    isVolcanoCoreInstalled,
    isVolcanoCoreCheckLoading: isVolcanoCoreInstalled === null,
  };
}

export function useVolcanoFlowInstalled() {
  const [isVolcanoFlowInstalled, setIsVolcanoFlowInstalled] = useState<boolean | null>(null);

  useEffect(() => {
    async function checkVolcanoFlowInstalled() {
      const isInstalled = await checkVolcanoFlowInstallation();
      setIsVolcanoFlowInstalled(!!isInstalled);
    }
    checkVolcanoFlowInstalled();
  }, []);

  return {
    isVolcanoFlowInstalled,
    isVolcanoFlowCheckLoading: isVolcanoFlowInstalled === null,
  };
}

export function useVolcanoTopologyInstalled() {
  const [isVolcanoTopologyInstalled, setIsVolcanoTopologyInstalled] = useState<boolean | null>(
    null
  );

  useEffect(() => {
    async function checkVolcanoTopologyInstalled() {
      const isInstalled = await checkVolcanoTopologyInstallation();
      setIsVolcanoTopologyInstalled(!!isInstalled);
    }
    checkVolcanoTopologyInstalled();
  }, []);

  return {
    isVolcanoTopologyInstalled,
    isVolcanoTopologyCheckLoading: isVolcanoTopologyInstalled === null,
  };
}
