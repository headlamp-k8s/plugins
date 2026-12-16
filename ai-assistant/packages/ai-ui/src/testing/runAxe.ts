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

import axe, { type Result } from 'axe-core';

/**
 * Runs axe against rendered UI and returns all DOM-verifiable accessibility violations.
 *
 * Color contrast is disabled because jsdom does not implement the canvas API
 * axe uses for contrast calculations. Browser and Storybook audits must cover it.
 *
 * @param container - Rendered DOM subtree to audit.
 * @returns Accessibility violations detected by axe.
 */
export async function runAxe(container: Element = document.body): Promise<Result[]> {
  const results = await axe.run(container, {
    rules: {
      'color-contrast': { enabled: false },
    },
  });
  return results.violations;
}
