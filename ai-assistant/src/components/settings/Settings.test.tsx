/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import type { ParsedSkill } from '@headlamp-k8s/ai-common/skills/parseSkill';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const skillManagerMock = vi.hoisted(() => ({
  constructorArgs: [] as unknown[][],
  loadedConfigs: [] as unknown[],
  invalidations: 0,
  skills: [] as ParsedSkill[],
}));
const policy = vi.hoisted(() => ({
  hidden: new Set<string>(),
  disabled: new Set<string>(),
  update: vi.fn(),
}));

vi.mock('@headlamp-k8s/ai-common/skills/config', async () => {
  const actual = await vi.importActual<typeof import('@headlamp-k8s/ai-common/skills/config')>(
    '@headlamp-k8s/ai-common/skills/config'
  );
  return {
    ...actual,
    getSkillsConfig: () => ({
      ...actual.DEFAULT_SKILLS_CONFIG,
      sources: [
        { type: 'git', url: 'https://github.com/example/repo', path: 'one', enabled: true },
        { type: 'git', url: 'https://github.com/example/repo', path: 'two', enabled: true },
      ],
    }),
  };
});

vi.mock('@headlamp-k8s/ai-common/skills/SkillManager', () => ({
  SkillManager: class {
    constructor(...args: unknown[]) {
      skillManagerMock.constructorArgs.push(args);
    }
    invalidateCache() {
      skillManagerMock.invalidations += 1;
    }
    setSkillCache() {}
    async loadAllSkillsWithErrors(config: unknown) {
      skillManagerMock.loadedConfigs.push(config);
      return { skills: skillManagerMock.skills, errors: [] };
    }
  },
}));

// Capture the props passed to SettingsPage so we can assert on them.
const capturedProps: Record<string, unknown>[] = [];
vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  SectionBox: ({ children, title }: { children: React.ReactNode; title: React.ReactNode }) => (
    <section>
      {title}
      {children}
    </section>
  ),
  SectionHeader: ({
    title,
    headerStyle = 'main',
  }: {
    title: React.ReactNode;
    headerStyle?: 'main' | 'subsection' | 'normal' | 'label';
  }) =>
    React.createElement(
      { main: 'h1', subsection: 'h2', normal: 'h3', label: 'h4' }[headerStyle],
      null,
      title
    ),
}));
vi.mock('@headlamp-k8s/ai-ui/components/settings/SettingsPage', () => ({
  SettingsPage: (props: Record<string, unknown>) => {
    capturedProps.push(props);
    return React.createElement('div', { 'data-testid': 'settings-page' });
  },
}));

vi.mock('@headlamp-k8s/ai-ui/testing/testMode', () => ({
  isTestModeCheck: () => false,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  Headlamp: { isRunningAsApp: () => false },
  useTranslation: () => ({ t: (key: string) => key, i18n: {} }),
  Settings: {
    get: () => undefined,
    isHidden: (_plugin: string, key: string) => policy.hidden.has(key),
    isDisabled: (_plugin: string, key: string) => policy.disabled.has(key),
    validateForPlugin: (_plugin: string, value: unknown) => ({
      valid: true,
      settings: value,
      errors: [],
    }),
  },
  Utils: { getCluster: () => 'production' },
}));

const pluginConfig = vi.hoisted(() => ({ value: { testMode: true } as Record<string, unknown> }));

vi.mock('../../pluginState', async () => {
  const tools = await vi.importActual<
    typeof import('@headlamp-k8s/ai-common/tools/settings/enabledTools')
  >('@headlamp-k8s/ai-common/tools/settings/enabledTools');
  return {
    AKS_AGENT_INSTALL_DOC_URL: 'https://example.com/docs',
    getAllAvailableTools: () => [],
    // Built-in tools plus one MCP tool, filtered like the real helper.
    getEnabledToolIdsIncludingMCP: async (settings: unknown) =>
      ['kubectl_get', 'kubectl_apply', 'mcp_server__list'].filter(id =>
        tools.isToolEnabled(settings, id)
      ),
    isToolEnabled: () => false,
    pluginStore: { get: () => ({}), update: policy.update },
    toggleTool: tools.toggleTool,
    usePluginConfig: () => pluginConfig.value,
  };
});

import * as HeadlampPlugin from '@kinvolk/headlamp-plugin/lib';
import { render, screen, waitFor } from '@testing-library/react';
import Settings, { SettingsRows, SettingsSection } from './Settings';

describe('Settings', () => {
  beforeEach(() => {
    policy.hidden.clear();
    policy.disabled.clear();
    policy.update.mockClear();
    pluginConfig.value = { testMode: true };
  });

  it('displays verified companion guidance and includes its byte count', async () => {
    capturedProps.length = 0;
    skillManagerMock.skills.push({
      metadata: { name: 'gadget', description: 'Guide' },
      content: 'Entry point',
      contentSizeBytes: 11,
      source: 'https://github.com/example/repo@v1.0.0/SKILL.md',
      references: [
        { path: 'references/install.md', content: 'Ask before installing.', contentSizeBytes: 22 },
      ],
    });
    try {
      render(React.createElement(Settings));
      const loadSkills = capturedProps[0].loadSkills as () => Promise<
        { content: string; contentSizeBytes: number }[]
      >;
      const [skill] = await loadSkills();
      expect(skill.content).toContain('## Reference: references/install.md');
      expect(skill.content).toContain('Ask before installing.');
      expect(skill.contentSizeBytes).toBe(new TextEncoder().encode(skill.content).byteLength);
    } finally {
      skillManagerMock.skills.length = 0;
    }
  });

  it('uses flexible descriptive rows rather than a fixed native label column', () => {
    render(
      <SettingsRows
        rows={[{ name: 'Readable helper text', value: <button>Toggle setting</button> }]}
      />
    );
    const label = screen.getByText('Readable helper text');
    const row = label.parentElement;
    expect(row && getComputedStyle(row).gridTemplateColumns).toBe('minmax(0, 1fr) auto');
    expect(screen.getByRole('button', { name: 'Toggle setting' })).toBeTruthy();
  });

  it('keeps native section actions beside the heading in a wrapping header', () => {
    render(
      <SettingsSection title="Layout preview" actions={<button>Add configuration</button>}>
        <p>Section content</p>
      </SettingsSection>
    );
    const heading = screen.getByRole('heading', { name: 'Layout preview' });
    const header = heading.parentElement?.parentElement;
    expect(header?.contains(screen.getByRole('button', { name: 'Add configuration' }))).toBe(true);
    expect(header && getComputedStyle(header).flexWrap).toBe('wrap');
    expect(screen.getByText('Section content')).toBeTruthy();
  });

  it('keeps parent sections above their level-three subsection headings', () => {
    render(
      <SettingsSection title="Skills">
        <h3>Suggested Skill Repositories</h3>
        <h3>Custom GitHub Repository Sources</h3>
      </SettingsSection>
    );
    expect(screen.getByRole('heading', { name: 'Skills', level: 2 })).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Suggested Skill Repositories', level: 3 })
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Custom GitHub Repository Sources', level: 3 })
    ).toBeTruthy();
  });

  it('injects native sections and descriptive settings rows', () => {
    capturedProps.length = 0;
    render(React.createElement(Settings));
    expect(capturedProps[0].SectionWrapper).toBeTypeOf('function');
    expect(capturedProps[0].SettingsTable).toBeTypeOf('function');
    expect(capturedProps[0].SettingsTable).toBe(SettingsRows);
  });

  it('logs when GitHub and Azure CLI auto-detection is available', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.stubGlobal('pluginRunCommand', vi.fn());
    try {
      render(React.createElement(Settings));

      expect(infoSpy).toHaveBeenCalledWith(
        '[ai-assistant auto-detect] GitHub and Azure CLI command runner is available: ' +
          'pluginRunCommand was injected.'
      );
    } finally {
      vi.unstubAllGlobals();
      infoSpy.mockRestore();
    }
  });

  it('logs when GitHub and Azure CLI auto-detection is unavailable', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      render(React.createElement(Settings));

      expect(warnSpy).toHaveBeenCalledWith(
        '[ai-assistant auto-detect] GitHub and Azure CLI detection is unavailable: ' +
          'pluginRunCommand was not injected. Ensure Headlamp grants runCmd-gh and runCmd-az permissions.'
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('logs when auto-detection is hidden outside app mode', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      render(React.createElement(Settings));

      expect(warnSpy).toHaveBeenCalledWith(
        '[ai-assistant auto-detect] Auto Detect UI is unavailable: ' +
          'Headlamp.isRunningAsApp() returned false.'
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('renders without crashing (guards against missing Holmes constant imports)', () => {
    capturedProps.length = 0;
    expect(() => render(React.createElement(Settings))).not.toThrow();
  });

  it('passes defined Holmes constants to SettingsPage', () => {
    capturedProps.length = 0;
    render(React.createElement(Settings));

    expect(capturedProps.length).toBeGreaterThan(0);
    const props = capturedProps[0];

    // These were previously undefined due to a missing import, causing a
    // ReferenceError at runtime that crashed the settings page.
    expect(props.defaultHolmesNamespace).toBeDefined();
    expect(typeof props.defaultHolmesNamespace).toBe('string');
    expect((props.defaultHolmesNamespace as string).length).toBeGreaterThan(0);

    expect(props.defaultHolmesServiceName).toBeDefined();
    expect(typeof props.defaultHolmesServiceName).toBe('string');

    expect(props.defaultHolmesPort).toBeDefined();
    expect(typeof props.defaultHolmesPort).toBe('number');
  });

  it('passes persisted test mode state to SettingsPage', () => {
    capturedProps.length = 0;
    render(React.createElement(Settings));
    expect(capturedProps[0].isTestMode).toBe(true);
  });

  it('defaults proactive diagnosis to disabled', () => {
    capturedProps.length = 0;
    render(React.createElement(Settings));
    expect(capturedProps[0].proactiveDiagnosisEnabled).toBe(false);
  });

  it('applies administrator hidden and disabled controls to the custom UI', () => {
    policy.hidden.add('previewEnabled');
    policy.hidden.add('enabledTools');
    policy.hidden.add('holmesNamespace');
    policy.disabled.add('proactiveDiagnosisEnabled');
    policy.disabled.add('holmesPort');
    capturedProps.length = 0;
    render(React.createElement(Settings));

    const props = capturedProps[0];
    expect(props.previewVisible).toBe(false);
    expect(props.tools).toBeUndefined();
    expect(props.proactiveDiagnosisDisabled).toBe(true);
    expect(props.hiddenHolmesFields).toContain('holmesNamespace');
    expect(props.disabledHolmesFields).toContain('holmesPort');

    (props.onProactiveDiagnosisChange as (enabled: boolean) => void)(true);
    expect(policy.update).not.toHaveBeenCalled();
  });

  function toggle(toolId: string) {
    capturedProps.length = 0;
    render(React.createElement(Settings));
    return (capturedProps[0].onToolToggle as (toolId: string) => Promise<void>)(toolId);
  }

  it('persists only enabled tools when toggling one tool', async () => {
    pluginConfig.value = { testMode: true, enabledTools: ['kubectl_get', 'kubectl_apply'] };
    await toggle('kubectl_apply');

    expect(policy.update).toHaveBeenCalledWith({ enabledTools: ['kubectl_get'] });
  });

  it('stores a string[] when toggling a tool on a fresh install', async () => {
    await toggle('kubectl_apply');

    await waitFor(() =>
      expect(policy.update).toHaveBeenCalledWith({
        enabledTools: ['kubectl_get', 'mcp_server__list'],
      })
    );
  });

  it('converts a legacy tool map to a string[] when toggling a tool', async () => {
    pluginConfig.value = { testMode: true, enabledTools: { kubectl_get: false } };
    await toggle('kubectl_apply');

    expect(policy.update).toHaveBeenCalledWith({ enabledTools: ['mcp_server__list'] });
  });

  it('keeps the legacy map shape without the schema settings API', async () => {
    const settings = (HeadlampPlugin as any).Settings;
    const validateForPlugin = settings.validateForPlugin;
    settings.validateForPlugin = undefined;
    try {
      await toggle('kubectl_apply');
    } finally {
      settings.validateForPlugin = validateForPlugin;
    }

    expect(policy.update).toHaveBeenCalledWith({ enabledTools: { kubectl_apply: false } });
  });

  it('omits the Holmes settings section on AKS Desktop', () => {
    capturedProps.length = 0;
    window.desktopApi = {
      registerAKSCluster: () => undefined,
    } as unknown as typeof window.desktopApi;
    try {
      render(React.createElement(Settings));
      expect(capturedProps[0].onHolmesConfigChange).toBeUndefined();
    } finally {
      delete window.desktopApi;
    }
  });

  it('loads one exact source identity without configuring ZIP extraction', async () => {
    capturedProps.length = 0;
    skillManagerMock.constructorArgs.length = 0;
    skillManagerMock.loadedConfigs.length = 0;
    skillManagerMock.invalidations = 0;
    render(React.createElement(Settings));
    const loadSkills = capturedProps[0].loadSkills as (
      onProgress?: unknown,
      sourceIdentity?: string,
      forceReload?: boolean
    ) => Promise<unknown[]>;
    await loadSkills(undefined, JSON.stringify(['git', 'https://github.com/example/repo', 'two']));
    expect(skillManagerMock.invalidations).toBe(0);
    await loadSkills(
      undefined,
      JSON.stringify(['git', 'https://github.com/example/repo', 'two']),
      true
    );
    expect(skillManagerMock.invalidations).toBe(1);
    expect(skillManagerMock.constructorArgs[0]).toHaveLength(2);
    expect(skillManagerMock.loadedConfigs[0]).toEqual(
      expect.objectContaining({
        sources: [expect.objectContaining({ path: 'two' })],
      })
    );
  });
});
