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

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        extends: './node_modules/@kinvolk/headlamp-plugin/config/vite.config.mjs',
        test: {
          name: 'plugin',
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: ['**/packages/**', '**/node_modules/**'],
        },
      },
      'packages/ai-common/vitest.config.ts',
      'packages/ai-ui/vitest.config.ts',
      {
        test: {
          name: 'ai-cli',
          root: './packages/ai-cli',
          include: ['src/**/*.test.ts'],
          testTimeout: 30_000,
          globals: true,
          passWithNoTests: true,
        },
      },
    ],
  },
});
