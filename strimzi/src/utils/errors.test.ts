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

import { getErrorMessage } from './errors';

describe('getErrorMessage', () => {
  it('should extract message from Error object', () => {
    const error = new Error('API failed');
    expect(getErrorMessage(error)).toBe('API failed');
  });

  it('should handle string errors', () => {
    expect(getErrorMessage('Something broke')).toBe('Something broke');
  });

  it('should handle objects with message property', () => {
    const error = { message: 'Custom error' };
    expect(getErrorMessage(error)).toBe('Custom error');
  });

  it('should handle objects with non-string message property', () => {
    const error = { message: 123 };
    expect(getErrorMessage(error)).toBe('An unknown error occurred');
  });

  it('should return fallback for null', () => {
    expect(getErrorMessage(null)).toBe('An unknown error occurred');
  });

  it('should return fallback for undefined', () => {
    expect(getErrorMessage(undefined)).toBe('An unknown error occurred');
  });

  it('should return fallback for numbers', () => {
    expect(getErrorMessage(123)).toBe('An unknown error occurred');
  });

  it('should return fallback for empty objects', () => {
    expect(getErrorMessage({})).toBe('An unknown error occurred');
  });
});
