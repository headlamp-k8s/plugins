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

import { ConfigStore } from '@kinvolk/headlamp-plugin/lib';
import { isOpenCostInstalled } from './request';

type Conf = {
  isEnabledInListView: boolean;
  namespace: string;
  serviceURL: string;
  defaultTimespan: string;
  displayCurrency: string;
};

export function getConfigStore(): ConfigStore<Conf> {
  return new ConfigStore<Conf>('@headlamp-k8s/opencost');
}

export async function getServiceDetails(): Promise<[string, string]> {
  const configStore = getConfigStore();

  const config = configStore.get();

  if (config?.serviceURL) {
    return [config?.namespace, config?.serviceURL];
  }

  const [installed, name, namespace] = await isOpenCostInstalled();
  if (installed) {
    return [namespace, name];
  }
  return ['', ''];
}

export function getDisplayCurrency(): string {
  const configStore = getConfigStore();
  const config = configStore.get();

  return config?.displayCurrency ?? '$';
}

export function getDisplayTimespan(): string {
  const configStore = getConfigStore();
  const config = configStore.get();

  return config?.defaultTimespan ?? '14d';
}
