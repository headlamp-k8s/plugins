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
import type { SkillSourceEntry } from '../SkillSettings/SkillSettings';
import SkillSourceEditorDialog, {
  type SkillSourceEditorDialogProps,
} from './SkillSourceEditorDialog';

const meta = {
  title: 'AI UI/SkillSourceEditorDialog',
  component: SkillSourceEditorDialog,
} satisfies Meta<typeof SkillSourceEditorDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const existingSkillSources: SkillSourceEntry[] = [
  { type: 'git', url: 'https://github.com/example/platform-skills', enabled: true },
];

export const newSkillSourceArgs: SkillSourceEditorDialogProps = {
  open: true,
  onClose: () => undefined,
  onSave: () => undefined,
  existingSources: existingSkillSources,
  allowLocalSources: true,
};
export const NewSource: Story = { args: newSkillSourceArgs };

export const existingSkillSource: SkillSourceEntry = {
  type: 'git',
  url: 'https://github.com/example/cluster-skills',
  ref: 'main',
  path: 'skills/',
  enabled: true,
  sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
};

export const editSkillSourceArgs: SkillSourceEditorDialogProps = {
  ...newSkillSourceArgs,
  source: existingSkillSource,
  existingSources: [...existingSkillSources, existingSkillSource],
};
export const EditExisting: Story = { args: editSkillSourceArgs };

export const closedSkillSourceArgs: SkillSourceEditorDialogProps = {
  ...newSkillSourceArgs,
  open: false,
};
export const Closed: Story = { args: closedSkillSourceArgs };

export const BrowserGitOnly: Story = {
  args: { ...newSkillSourceArgs, allowLocalSources: false },
};
