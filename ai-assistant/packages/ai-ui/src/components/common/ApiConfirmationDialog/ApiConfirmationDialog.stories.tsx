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
import ApiConfirmationDialog, { type ApiConfirmationDialogProps } from './ApiConfirmationDialog';

const meta = {
  title: 'AI UI/ApiConfirmationDialog',
  component: ApiConfirmationDialog,
} satisfies Meta<typeof ApiConfirmationDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const podBody = JSON.stringify({
  apiVersion: 'v1',
  kind: 'Pod',
  metadata: { name: 'example-pod', namespace: 'default' },
});

export const postRequestArgs: ApiConfirmationDialogProps = {
  open: true,
  onClose: () => undefined,
  method: 'POST',
  url: '/api/v1/namespaces/default/pods',
  body: podBody,
  onConfirm: () => undefined,
};
export const PostRequest: Story = { args: postRequestArgs };
export const GetRequest: Story = { args: { ...postRequestArgs, method: 'GET', body: undefined } };
export const PutRequest: Story = { args: { ...postRequestArgs, method: 'PUT' } };
export const DeleteRequest: Story = {
  args: { ...postRequestArgs, method: 'DELETE', body: undefined },
};
export const Loading: Story = { args: { ...postRequestArgs, isLoading: true } };
