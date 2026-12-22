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

import { describe, expect, it } from 'vitest';
import { buildMCPToolName, parseMCPToolName } from './toolName';

describe('parseMCPToolName', () => {
  it('splits server-qualified names', () => {
    expect(parseMCPToolName('github__search_code')).toEqual({
      serverName: 'github',
      toolName: 'search_code',
    });
  });

  it('uses the default server for unqualified names', () => {
    expect(parseMCPToolName('search_code')).toEqual({
      serverName: 'default',
      toolName: 'search_code',
    });
  });

  it('preserves additional separators in the tool name', () => {
    expect(parseMCPToolName('myserver__helm__test')).toEqual({
      serverName: 'myserver',
      toolName: 'helm__test',
    });
  });
});

describe('buildMCPToolName', () => {
  it('round-trips through parseMCPToolName', () => {
    const name = buildMCPToolName('local', 'echo');

    expect(name).toBe('local__echo');
    expect(parseMCPToolName(name)).toEqual({ serverName: 'local', toolName: 'echo' });
  });
});
