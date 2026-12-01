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
import LoadingButton, { LoadingButtonProps } from './LoadingButton';

export default {
  title: 'LoadingButton',
  component: LoadingButton,
} as Meta;

// Template for a story
const Template: StoryFn<LoadingButtonProps> = args => <LoadingButton {...args} />;

// Default state story
export const Default = Template.bind({});
Default.args = {
  progress: 0,
  onCancel: () => console.log('Cancel clicked'),
};

// Story with progress
export const WithProgress = Template.bind({});
WithProgress.args = {
  progress: 50,
  onCancel: () => console.log('Cancel clicked'),
};

// Story with progress at 100%
export const CompleteProgress = Template.bind({});
CompleteProgress.args = {
  progress: 100,
  onCancel: () => console.log('Cancel clicked'),
};
