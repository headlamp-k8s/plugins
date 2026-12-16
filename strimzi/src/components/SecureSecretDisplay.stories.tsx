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

import { Meta, StoryObj } from '@storybook/react';
import { SecureSecretDisplay } from './SecureSecretDisplay';

const meta: Meta<typeof SecureSecretDisplay> = {
  title: 'strimzi/SecureSecretDisplay',
  component: SecureSecretDisplay,
  argTypes: {
    onClose: { action: 'onClose' },
  },
};
export default meta;

type Story = StoryObj<typeof SecureSecretDisplay>;

export const SecurityWarning: Story = {
  args: {
    isOpen: true,
    secretValue: 'would-be-secret',
    secretType: 'password',
    resourceName: 'default/app-producer',
    onClose: () => {},
  },
};

export const CertificateFlow: Story = {
  args: {
    isOpen: true,
    secretValue: '-----BEGIN CERTIFICATE-----\nMOCK\n-----END CERTIFICATE-----',
    secretType: 'certificate',
    resourceName: 'kafka/tls-client',
    onClose: () => {},
  },
};
