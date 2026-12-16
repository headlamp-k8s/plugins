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
import React from 'react';
import { TestProvider } from '../common/TestProvider';
import { mockKatibSuggestion } from './__fixtures__/mockData';
import { KatibSuggestionsDetail } from './KatibSuggestionsDetail';

const meta: Meta<typeof KatibSuggestionsDetail> = {
  title: 'Kubeflow/Katib/KatibSuggestionsDetail',
  component: KatibSuggestionsDetail,
  decorators: [
    Story => (
      <TestProvider>
        <Story />
      </TestProvider>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component: 'Detail view for a Katib Suggestion.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof KatibSuggestionsDetail>;

export const Default: Story = {
  args: {
    name: mockKatibSuggestion.metadata.name,
    namespace: mockKatibSuggestion.metadata.namespace,
  },
};
