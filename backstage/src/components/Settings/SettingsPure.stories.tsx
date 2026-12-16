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

import { Meta, StoryFn } from '@storybook/react';
import React from 'react';
import { SettingsPure, SettingsPureProps } from './SettingsPure';

export default {
  title: 'Components/SettingsPure',
  component: SettingsPure,
} as Meta;

const Template: StoryFn<SettingsPureProps> = args => <SettingsPure {...args} />;

export const Default = Template.bind({});
Default.args = {
  data: {
    cluster1: { backstageUrl: 'https://backstage.example.com' },
    cluster2: { backstageUrl: '' },
  },
  clusters: { cluster1: {}, cluster2: {} },
  selectedCluster: 'cluster1',
  validUrl: true,
  onClusterChange: () => {},
  onUrlChange: () => {},
};

export const InvalidUrl = Template.bind({});
InvalidUrl.args = {
  ...Default.args,
  validUrl: false,
  data: {
    cluster1: { backstageUrl: 'invalid-url' },
    cluster2: { backstageUrl: '' },
  },
};
