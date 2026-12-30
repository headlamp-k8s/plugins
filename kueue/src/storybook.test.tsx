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

/** @vitest-environment jsdom */
import { lightTheme } from '@kinvolk/headlamp-plugin/lib/components/App/defaultAppThemes';
import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import { ThemeProvider } from '@mui/material/styles';
import { composeStories, type Meta, type StoryObj } from '@storybook/react';
import { QueryClient, QueryClientProvider, skipToken } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, it, vi } from 'vitest';

vi.mock('@kinvolk/headlamp-plugin/lib/stateless/findKubeconfigByClusterName', () => ({
  findKubeconfigByClusterName: async () => null,
}));
vi.mock('@xterm/xterm', () => ({ Terminal: class {} }));

const server = setupServer();
const theme = createMuiTheme(lightTheme);

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

type StoryModule = { default: Meta } & Record<string, StoryObj>;
const stories = import.meta.glob<StoryModule>('./**/*.stories.tsx', { eager: true });

for (const [view, examples] of Object.entries(stories)) {
  describe(view, () => {
    for (const [name, Story] of Object.entries(composeStories(examples))) {
      it(name, { timeout: 10000 }, async () => {
        server.use(...Story.parameters.msw.handlers.story);
        const client = new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: skipToken } },
        });
        const { container } = render(
          <QueryClientProvider client={client}>
            <ThemeProvider theme={theme}>
              <Story />
            </ThemeProvider>
          </QueryClientProvider>
        );
        await Story.play({ canvasElement: container });
      });
    }
  });
}
