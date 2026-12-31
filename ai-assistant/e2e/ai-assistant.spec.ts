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

import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const screenshotsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'screenshots');

test.describe.serial('AI Assistant on KWOK', () => {
  test.beforeAll(() => {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  });

  test('seeds AKS skills during plugin startup', async ({ page }) => {
    await page.addInitScript(() => {
      const headlamp = window as typeof window & {
        desktopApi?: unknown;
        pluginLib?: {
          Headlamp: { prototype: { getProductName: () => string } };
        };
      };
      headlamp.desktopApi = {
        receive: (channel: string, callback: (value: unknown) => void) => {
          if (channel === 'plugin-permission-secrets') callback({});
          return () => undefined;
        },
        send: () => undefined,
      };

      let pluginLib = headlamp.pluginLib;
      Object.defineProperty(headlamp, 'pluginLib', {
        configurable: true,
        get: () => pluginLib,
        set: value => {
          pluginLib = value;
          if (pluginLib?.Headlamp) {
            pluginLib.Headlamp.prototype.getProductName = () => 'AKS-Desktop';
          }
        },
      });
    });

    await page.goto('/c/main/nodes');
    const tokenLogin = page.getByRole('button', { name: 'Use A Token' });
    if (await tokenLogin.isVisible()) {
      const token = process.env.HEADLAMP_TOKEN;
      expect(
        token,
        'HEADLAMP_TOKEN must be set when Headlamp requires authentication'
      ).toBeTruthy();
      await tokenLogin.click();
      await page.getByRole('textbox', { name: 'ID token' }).fill(token!);
      await page.getByRole('button', { name: 'Authenticate' }).click();
    }
    await expect(page.getByRole('button', { name: 'AI Assistant' })).toBeVisible();

    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const configs = JSON.parse(localStorage.getItem('pluginConfigs') || '{}');
            const config = configs['@headlamp-k8s/ai-assistant'];
            const seeded = config?.skills?.sources?.some(
              (source: { url?: string; path?: string; ref?: string }) =>
                source.url === 'https://github.com/microsoft/azure-skills' &&
                source.path === 'skills/azure-kubernetes' &&
                Boolean(source.ref)
            );
            const headlamp = window as typeof window & {
              desktopApi?: unknown;
            };
            return {
              desktopBridgePresent: Boolean(headlamp.desktopApi),
              seeded: Boolean(seeded),
            };
          }),
        { timeout: 60_000 }
      )
      .toEqual({
        desktopBridgePresent: true,
        seeded: true,
      });
  });

  test('covers the main assistant scenarios', async ({ page }) => {
    await page.goto('/c/main/nodes');

    const tokenLogin = page.getByRole('button', { name: 'Use A Token' });
    if (await tokenLogin.isVisible()) {
      const token = process.env.HEADLAMP_TOKEN;
      expect(
        token,
        'HEADLAMP_TOKEN must be set when Headlamp requires authentication'
      ).toBeTruthy();
      await tokenLogin.click();
      await page.getByRole('textbox', { name: 'ID token' }).fill(token!);
      await page.getByRole('button', { name: 'Authenticate' }).click();
    }

    await expect(page.getByText('kwok-worker', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'AI Assistant' })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotsDir, '01-kwok-cluster.png'),
      fullPage: true,
    });

    await page.goto('/settings/plugins/%40headlamp-k8s%2Fai-assistant');

    const advanced = page.getByRole('button', { name: /^Advanced/ });
    await expect(advanced).toHaveAttribute('aria-expanded', 'false');
    await expect(
      page.getByRole('heading', { name: 'Developer Options', exact: true })
    ).toBeHidden();
    await expect(page.getByRole('heading', { name: 'No Configured Providers' })).toBeVisible();

    const previewFeatures = page.getByRole('checkbox', { name: 'Preview Features' });
    await expect(previewFeatures).toBeChecked();
    await previewFeatures.uncheck();
    await expect(page.getByRole('button', { name: 'AI Assistant' })).toBeHidden();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('pluginConfigs')))
      .toContain('"previewEnabled":false');
    await page.reload();
    await expect(previewFeatures).not.toBeChecked();
    await expect(page.getByRole('button', { name: 'AI Assistant' })).toBeHidden();
    await previewFeatures.check();
    await expect(page.getByRole('button', { name: 'AI Assistant' })).toBeVisible();

    await advanced.click();
    await expect(advanced).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('checkbox', { name: 'Mock Testing Model' }).check();

    await expect(page.getByRole('checkbox', { name: 'Mock Testing Model' })).toBeChecked();
    await expect(page.getByRole('heading', { name: 'Configured Providers' })).toBeVisible();
    await expect(page.getByText('Mock Testing Model', { exact: true }).first()).toBeVisible();
    const mockProviderRow = page
      .getByRole('table', { name: 'Configured Providers' })
      .getByRole('row')
      .filter({
        has: page.getByRole('button', {
          name: 'More options for Mock Testing Model',
          exact: true,
        }),
      });
    await expect(mockProviderRow.getByRole('cell', { name: 'Default', exact: true })).toBeVisible();

    const fakeMCP = page.getByRole('checkbox', { name: 'Fake MCP Server' });
    await fakeMCP.check();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('pluginConfigs')))
      .toContain('"enableFakeMCP":true');
    await page.reload();
    await expect(advanced).toHaveAttribute('aria-expanded', 'false');
    await advanced.click();
    await expect(fakeMCP).toBeChecked();
    await page.screenshot({
      path: path.join(screenshotsDir, '10-mock-mcp-settings.png'),
      fullPage: true,
    });

    const mockSkillContent = `---
name: mock-pod-troubleshooting
description: Diagnose unhealthy Kubernetes pods using events and logs
version: 1.0.0
tags: [kubernetes, troubleshooting]
---
# Mock Pod Troubleshooting

Inspect pod status, recent events, and container logs before recommending a fix.`;
    await page.route(
      'https://api.github.com/repos/headlamp-k8s/mock-skills/git/trees/e2e?recursive=1',
      route =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            truncated: false,
            tree: [
              {
                type: 'blob',
                path: 'skills/pod-troubleshooting/SKILL.md',
                size: Buffer.byteLength(mockSkillContent),
              },
            ],
          }),
        })
    );
    await page.route(
      'https://raw.githubusercontent.com/headlamp-k8s/mock-skills/e2e/skills/pod-troubleshooting/SKILL.md',
      route => route.fulfill({ status: 200, contentType: 'text/markdown', body: mockSkillContent })
    );
    await page.getByRole('button', { name: 'Add Repository' }).click();
    await page
      .getByRole('textbox', { name: 'Repository URL' })
      .fill('https://github.com/headlamp-k8s/mock-skills');
    await page.getByRole('textbox', { name: 'Ref (branch, tag, or SHA)' }).fill('e2e');
    await page.getByRole('textbox', { name: 'Subdirectory' }).fill('skills');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await page.getByRole('button', { name: 'View Loaded Skills' }).click();
    await expect(page.getByRole('heading', { name: 'Loaded Skills' })).toBeVisible();
    await expect(page.getByText('mock-pod-troubleshooting')).toBeVisible();
    await expect(page.getByText(/Diagnose unhealthy Kubernetes pods/)).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();

    const kubernetesTool = page.getByRole('checkbox', {
      name: 'Enable or disable Kubernetes API Request',
    });
    await expect(kubernetesTool).toBeChecked();
    await kubernetesTool.uncheck();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('pluginConfigs')))
      .toContain('"enabledTools":[]');
    await page.reload();
    await expect(kubernetesTool).not.toBeChecked();
    await kubernetesTool.check();

    await page.getByRole('textbox', { name: 'Namespace' }).fill('ai-e2e');
    await page.getByRole('textbox', { name: 'Service name' }).fill('holmes-e2e');
    const holmesPort = page.getByRole('spinbutton', { name: 'Port' });
    await holmesPort.fill('8080');
    await holmesPort.press('Tab');
    await expect(holmesPort).toHaveValue('8080');
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('pluginConfigs')))
      .toContain('"holmesPort":8080');
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Namespace' })).toHaveValue('ai-e2e');
    await expect(page.getByRole('textbox', { name: 'Service name' })).toHaveValue('holmes-e2e');
    await expect(page.getByRole('spinbutton', { name: 'Port' })).toHaveValue('8080');
    await expect(kubernetesTool).toBeChecked();
    await page.screenshot({
      path: path.join(screenshotsDir, '02-mock-settings.png'),
      fullPage: true,
    });

    await page.evaluate(() => {
      const headlamp = window as typeof window & {
        pluginLib: {
          Headlamp: { prototype: { getProductName: () => string } };
        };
        desktopApi?: unknown;
        __originalProductName?: () => string;
      };
      headlamp.__originalProductName = headlamp.pluginLib.Headlamp.prototype.getProductName;
      headlamp.pluginLib.Headlamp.prototype.getProductName = () => 'AKS desktop';
      headlamp.desktopApi = {};
    });
    await page.getByRole('button', { name: 'AI Assistant' }).click();
    await expect(page.getByRole('textbox', { name: 'Ask AI' })).toBeVisible();
    await expect(page.getByLabel('Assistant mode')).toBeHidden();
    await page
      .getByRole('complementary', { name: 'AI Assistant panel' })
      .getByRole('button', { name: 'Close' })
      .click();
    await page.evaluate(() => {
      const headlamp = window as typeof window & {
        pluginLib: {
          Headlamp: { prototype: { getProductName: () => string } };
        };
        desktopApi?: unknown;
        __originalProductName?: () => string;
      };
      if (headlamp.__originalProductName) {
        headlamp.pluginLib.Headlamp.prototype.getProductName = headlamp.__originalProductName;
      }
      delete headlamp.__originalProductName;
      delete headlamp.desktopApi;
    });
    await page.reload();
    await expect(page.getByRole('button', { name: 'AI Assistant' })).toBeVisible();

    await page.getByRole('button', { name: 'AI Assistant' }).click();
    await expect(page.getByText('AI Assistant (preview)', { exact: true })).toBeVisible();
    await page.getByLabel('Assistant mode').click();
    await page.getByRole('option', { name: 'Chat' }).click();
    await expect(page.getByLabel('Provider and model')).toContainText('default');

    const promptInput = page.locator('#deployment-ai-prompt');
    await expect(page.getByLabel('Ask AI')).toBeVisible();
    await expect(promptInput).toBeEnabled();
    await promptInput.fill('What is a Pod?');
    await promptInput.press('Enter');

    await expect(page.getByText(/Kubernetes resource managed by the API server/i)).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotsDir, '03-mock-model-chat.png'),
      fullPage: true,
    });

    await promptInput.fill('List all Pod in demo');
    await promptInput.press('Enter');

    await expect(page.getByText(/kubectl get Pod -n demo/i)).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotsDir, '05-mock-model-kubectl-guidance.png'),
      fullPage: true,
    });

    await page
      .getByRole('complementary', { name: 'AI Assistant panel' })
      .getByRole('button', { name: 'Close' })
      .click();
    await advanced.click();
    await page.getByRole('checkbox', { name: 'Mock Testing Agent' }).check();
    await expect(page.getByRole('checkbox', { name: 'Mock Testing Agent' })).toBeChecked();

    await page.getByRole('button', { name: 'AI Assistant' }).click();
    await page.getByLabel('Assistant mode').click();
    await page.getByRole('option', { name: 'Holmes Agent' }).click();
    await expect(page.getByLabel('Ask Holmes (Agent Mode)')).toBeEnabled();

    await page
      .getByRole('complementary', { name: 'AI Assistant panel' })
      .getByRole('button', { name: 'Close' })
      .click();
    await page.goto('/c/main');

    await page.getByRole('button', { name: 'AI Assistant' }).click();

    await expect(promptInput).toBeVisible();
    await promptInput.fill('why is my pod failing');
    await promptInput.press('Enter');

    await expect(page.getByText(/nginx-abc123.*CrashLoopBackOff/i).last()).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotsDir, '04-mock-agent-diagnosis.png'),
      fullPage: true,
    });

    await promptInput.fill('what is running in my cluster');
    await promptInput.press('Enter');

    await expect(page.getByText(/Everything looks healthy/i).last()).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotsDir, '06-mock-agent-cluster-exploration.png'),
      fullPage: true,
    });

    await page
      .getByRole('complementary', { name: 'AI Assistant panel' })
      .getByRole('button', { name: 'Close' })
      .click();
    await page.goto('/settings/plugins/%40headlamp-k8s%2Fai-assistant');
    await advanced.click();
    await page.getByRole('checkbox', { name: 'Mock Testing Model' }).uncheck();
    await page.getByRole('checkbox', { name: 'Mock Testing Agent' }).uncheck();
    await expect(page.getByRole('heading', { name: 'No Configured Providers' })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('pluginConfigs')))
      .toContain('"enableMockAgent":false');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'No Configured Providers' })).toBeVisible();

    await page.getByRole('button', { name: 'AI Assistant' }).click();
    await expect(page.getByRole('heading', { name: 'AI Assistant Setup Required' })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotsDir, '09-no-provider-setup.png'),
      fullPage: true,
    });
  });

  test('navigates resource links within Headlamp', async ({ context, page }) => {
    await page.goto('/c/main/nodes');

    const tokenLogin = page.getByRole('button', { name: 'Use A Token' });
    if (await tokenLogin.isVisible()) {
      const token = process.env.HEADLAMP_TOKEN;
      expect(
        token,
        'HEADLAMP_TOKEN must be set when Headlamp requires authentication'
      ).toBeTruthy();
      await tokenLogin.click();
      await page.getByRole('textbox', { name: 'ID token' }).fill(token!);
      await page.getByRole('button', { name: 'Authenticate' }).click();
    }

    await page.goto('/settings/plugins/%40headlamp-k8s%2Fai-assistant');
    await page.getByRole('button', { name: /^Advanced/ }).click();
    await page.getByRole('checkbox', { name: 'Mock Testing Model' }).check();
    await page.getByRole('checkbox', { name: /Test Mode/ }).check();
    await page.getByRole('button', { name: 'AI Assistant' }).click();

    await page.getByRole('button', { name: 'Add Test Response' }).click();
    await page
      .getByRole('textbox', { name: 'Response Content' })
      .fill(
        '[web](https://headlamp/resource-details?cluster=main&kind=Deployment&resource=web&ns=demo)'
      );
    await page.getByRole('button', { name: 'Add Response' }).click();

    const resourceLink = page.getByRole('link', { name: 'web', exact: true });
    await expect(resourceLink).not.toHaveAttribute('target', '_blank');
    const pageCount = context.pages().length;
    await resourceLink.click();
    await expect(page).toHaveURL(/\/c\/main\/deployments\/demo\/web$/);
    await expect.poll(() => context.pages().length).toBe(pageCount);
  });
});
