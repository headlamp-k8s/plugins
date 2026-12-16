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

import type { Meta, StoryObj } from '@storybook/react';
import YamlDisplay, { type YamlDisplayProps } from './YamlDisplay';

const meta = { title: 'AI UI/YamlDisplay', component: YamlDisplay } satisfies Meta<
  typeof YamlDisplay
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const deploymentYaml = `---
  apiVersion: apps/v1
  kind: Deployment
  metadata:
    name: nginx-deployment
  spec:
    replicas: 3
---`;

export const deploymentYamlArgs: YamlDisplayProps = {
  yaml: deploymentYaml,
  title: 'Apply Deployment',
  onOpenInEditor: () => undefined,
};
export const DeploymentYaml: Story = { args: deploymentYamlArgs };

export const serviceYamlArgs: YamlDisplayProps = {
  yaml: `apiVersion: v1
kind: Service
metadata:
  name: webapp-service`,
  onOpenInEditor: () => undefined,
};
export const ServiceYaml: Story = { args: serviceYamlArgs };

export const invalidYamlArgs: YamlDisplayProps = {
  yaml: 'plain text',
};
export const InvalidYaml: Story = { args: invalidYamlArgs };
