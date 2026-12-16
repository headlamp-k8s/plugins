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

import React from 'react';
import { Meta, StoryObj } from '@storybook/react';
import { Toast, ToastMessage } from './Toast';

const meta: Meta<typeof Toast> = {
  title: 'strimzi/Toast',
  component: Toast,
};
export default meta;

function ToastHarness(props: { toast: ToastMessage | null }) {
  const [current, setCurrent] = React.useState<ToastMessage | null>(props.toast);
  React.useEffect(() => {
    setCurrent(props.toast);
  }, [props.toast]);
  return (
    <div style={{ minHeight: 120, position: 'relative' }}>
      <Toast toast={current} onClose={() => setCurrent(null)} />
    </div>
  );
}

type Story = StoryObj<typeof Toast>;

export const Success: Story = {
  render: () => (
    <ToastHarness toast={{ message: 'Topic created successfully', type: 'success', duration: 60000 }} />
  ),
};

export const Error: Story = {
  render: () => (
    <ToastHarness toast={{ message: 'Failed to connect to the cluster', type: 'error', duration: 60000 }} />
  ),
};

export const Info: Story = {
  render: () => (
    <ToastHarness toast={{ message: 'Sync in progress…', type: 'info', duration: 60000 }} />
  ),
};

export const Dismissed: Story = {
  render: () => <ToastHarness toast={null} />,
};
