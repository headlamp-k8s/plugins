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

import { describe, expect, it } from 'vitest';
import { formatString, toSafeFileName } from './stringFormatting';

describe('formatString', () => {
  it('replaces a basic placeholder', () => {
    expect(formatString('Hello {0}', 'World')).toBe('Hello World');
  });

  it('replaces multiple placeholders', () => {
    expect(formatString('{0} and {1}', 'A', 'B')).toBe('A and B');
  });

  it('keeps placeholders when args are missing', () => {
    expect(formatString('{0} {1}', 'A')).toBe('A {1}');
  });

  it('returns the original string when there are no placeholders', () => {
    expect(formatString('Hello world')).toBe('Hello world');
  });

  it('returns an empty string unchanged', () => {
    expect(formatString('')).toBe('');
  });

  it('replaces repeated placeholders', () => {
    expect(formatString('{0} {0}', 'X')).toBe('X X');
  });

  it('stringifies non-string replacement values', () => {
    expect(formatString('{0} {1} {2}', 42, true, null)).toBe('42 true null');
  });

  it('stringifies falsy defined values', () => {
    expect(formatString('{0}:{1}:{2}', 0, false, '')).toBe('0:false:');
  });

  it('preserves placeholders for explicit undefined and zero-padded indices', () => {
    expect(formatString('{0} {00} {01}', undefined, 'one')).toBe('{0} {00} {01}');
  });
});

describe('toSafeFileName', () => {
  it.each([
    ['my pod', 'my-pod'],
    ['--a//b--', 'a-b'],
    ['ns/pod.v1_x', 'ns-pod.v1_x'],
    ['///', 'fallback'],
    ['', 'fallback'],
  ])('converts %j to %j', (name, expected) => {
    expect(toSafeFileName(name, 'fallback')).toBe(expected);
  });

  it('trims long dash runs in linear time', () => {
    const name = `a${'-'.repeat(100_000)}a`;
    const start = performance.now();
    expect(toSafeFileName(name, 'fallback')).toBe(name);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
