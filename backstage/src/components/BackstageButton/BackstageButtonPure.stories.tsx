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
import { BackstageButtonPure, BackstageButtonPureProps } from './BackstageButtonPure';

export default {
  title: 'Components/BackstageButtonPure',
  component: BackstageButtonPure,
  argTypes: {
    kubernetesId: { control: 'text' },
    namespace: { control: 'text' },
    backstageUrl: { control: 'text' },
    isInIframe: { control: 'boolean' },
    onIframeMessage: { action: 'iframe message' },
  },
} as Meta;

const Template: StoryFn<BackstageButtonPureProps> = args => <BackstageButtonPure {...args} />;

export const Default = Template.bind({});
Default.args = {
  kubernetesId: 'example-id',
  namespace: 'default',
  backstageUrl: 'https://backstage.example.com',
  isInIframe: false,
};

export const InIframe = Template.bind({});
InIframe.args = {
  ...Default.args,
  isInIframe: true,
  onIframeMessage: (message: { action: string; redirectPath: string }) => {
    window.alert(`iframe message: ${JSON.stringify(message)}`);
  },
};
