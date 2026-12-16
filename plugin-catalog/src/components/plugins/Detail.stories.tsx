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

import { configureStore } from '@reduxjs/toolkit';
import { Meta, StoryFn } from '@storybook/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { PluginDetailResp, PurePluginDetail, PurePluginDetailProps } from './Detail';

const store = configureStore({
  reducer: (state = { drawerMode: { isDetailDrawerEnabled: false } }) => state,
});

export default {
  title: 'Detail',
  component: PurePluginDetail,
} as Meta;

const Template: StoryFn<PurePluginDetailProps> = args => (
  <MemoryRouter>
    <Provider store={store}>
      <PurePluginDetail {...args} />
    </Provider>
  </MemoryRouter>
);

const samplePluginDetail: PluginDetailResp = {
  isInstalled: true,
  currentVersion: '1.0.0',
  packageName: 'sample-plugin',
  updateAvailable: true,
  package_id: '1',
  name: 'sample-plugin',
  normalized_name: 'sample-plugin',
  is_operator: false,
  display_name: 'Sample Plugin',
  description: 'This is a sample plugin description that demonstrates the PluginCard component.',
  logo_image_id: 'default_logo',
  readme: '# Sample Plugin\n\nThis is the README for the sample plugin.',
  data: {
    'headlamp/plugin/archive-url': 'https://example.com/archive',
    'headlamp/plugin/distro-compat': 'Any',
    'headlamp/plugin/version-compat': '1.0.0',
    'headlamp/plugin/archive-checksum': 'abc123',
  },
  version: '1.0.0',
  available_versions: [
    { version: '1.0.0', contains_security_updates: false, prerelease: false, ts: 1625247600 },
    { version: '1.1.0', contains_security_updates: true, prerelease: false, ts: 1625334000 },
  ],
  deprecated: false,
  contains_security_updates: false,
  prerelease: false,
  signed: true,
  has_values_schema: false,
  has_changelog: false,
  ts: 1625247600,
  repository: {
    repository_id: 'repo1',
    name: 'sample-repo',
    display_name: 'Sample Repository',
    url: 'https://example.com',
    branch: 'main',
    private: false,
    kind: 0,
    verified_publisher: true,
    official: true,
    scanner_disabled: false,
    user_alias: 'user1',
  },
  stats: {
    subscriptions: 10,
    webhooks: 5,
  },
  production_organizations_count: 2,
  relative_path: '/plugins/sample-plugin',
};

export const Default = Template.bind({});
Default.args = {
  pluginDetail: samplePluginDetail,
  currentAction: null,
  currentActionState: null,
  currentActionMessage: null,
  currentActionProgress: 0,
  selectedVersion: '1.0.0',
  onVersionChange: version => alert(`Version changed to ${version}`),
  onInstall: version => alert(`Install action triggered for version ${version}`),
  onUpdate: pluginName => alert(`Update action triggered for ${pluginName}`),
  onUninstall: pluginName => alert(`Uninstall action triggered for ${pluginName}`),
  onCancel: () => alert('Cancel action triggered'),
};

export const Installable = Template.bind({});
Installable.args = {
  ...Default.args,
  pluginDetail: { ...samplePluginDetail, isInstalled: false, version: '1.1.0' },
  selectedVersion: '1.1.0',
};

export const Installing = Template.bind({});
Installing.args = {
  ...Default.args,
  currentAction: 'Install',
  currentActionState: 'in-progress',
  currentActionMessage: 'Installing plugin...',
  currentActionProgress: 50,
};

export const Updating = Template.bind({});
Updating.args = {
  ...Default.args,
  currentAction: 'Update',
  currentActionState: 'in-progress',
  currentActionMessage: 'Updating plugin...',
  currentActionProgress: 70,
};

export const Uninstalling = Template.bind({});
Uninstalling.args = {
  ...Default.args,
  currentAction: 'Uninstall',
  currentActionState: 'in-progress',
  currentActionMessage: 'Uninstalling plugin...',
  currentActionProgress: 30,
};
