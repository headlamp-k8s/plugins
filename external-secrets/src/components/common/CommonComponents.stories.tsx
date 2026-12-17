import { Meta, StoryFn } from '@storybook/react';
import { NotInstalledBanner, ReadyStatusLabel, SecretDataSection } from './CommonComponents';

export default {
  title: 'ExternalSecrets/CommonComponents',
} as Meta;

export const NotInstalled: StoryFn = () => <NotInstalledBanner />;

export const NotInstalledLoading: StoryFn = () => <NotInstalledBanner isLoading />;

export const ReadyLabel: StoryFn = () => <ReadyStatusLabel status="True" />;

export const NotReadyLabel: StoryFn = () => (
  <ReadyStatusLabel status="False" reason="SecretSyncedError" />
);

export const UnknownLabel: StoryFn = () => (
  <ReadyStatusLabel status="Unknown" reason="WaitForReadiness" />
);

export const MissingReadyLabel: StoryFn = () => <ReadyStatusLabel />;

export const DataMappings: StoryFn = () => (
  <SecretDataSection
    data={[
      { secretKey: 'username', remoteRef: { key: 'prod/db', property: 'user' } },
      { secretKey: 'password', remoteRef: { key: 'prod/db', property: 'pass' } },
    ]}
    dataFrom={[
      { extract: { key: 'prod/db-extras' } },
      { find: { path: 'prod/', tags: { env: 'prod', app: 'db' } } },
      { sourceRef: { generatorRef: { kind: 'Password', name: 'db-password' } } },
    ]}
  />
);

export const DataMappingsEmpty: StoryFn = () => <SecretDataSection />;
