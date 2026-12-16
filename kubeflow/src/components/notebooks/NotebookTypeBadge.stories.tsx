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
import { NotebookTypeBadge } from '../common/NotebookTypeBadge';

const meta: Meta<typeof NotebookTypeBadge> = {
  title: 'Kubeflow/Badges/NotebookTypeBadge',
  component: NotebookTypeBadge,
  parameters: {
    docs: {
      description: {
        component:
          'Badge that derives the notebook flavor (Jupyter / VS Code / RStudio / Custom) from the container image string.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof NotebookTypeBadge>;

export const Jupyter: Story = {
  args: { image: 'kubeflownotebookswg/jupyter-scipy:v1.8.0' },
};

export const VSCode: Story = {
  args: { image: 'kubeflownotebookswg/codeserver-python:v1.8.0' },
};

export const RStudio: Story = {
  args: { image: 'kubeflownotebookswg/rstudio-tidyverse:v1.8.0' },
};

export const Custom: Story = {
  args: { image: 'my-registry/custom-ml:v2' },
};

export const EmptyImage: Story = {
  args: { image: '' },
};
