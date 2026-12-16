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

/**
 * Utility functions for type-safe error handling.
 * These functions help extract error messages from unknown error types
 * thrown by API calls, network requests, or other operations.
 */

/**
 * Extracts a user-friendly error message from an unknown error type.
 *
 * This function handles various error formats that can be thrown:
 * - Standard Error objects
 * - String errors
 * - Objects with a message property
 * - Unknown types
 *
 * @param error - The error of unknown type to extract a message from
 * @returns A string error message suitable for display to the user
 *
 * @example
 * ```typescript
 * try {
 *   await ApiProxy.request('/api/endpoint');
 * } catch (err: unknown) {
 *   const message = getErrorMessage(err);
 *   setError(message);
 * }
 * ```
 */
export function getErrorMessage(error: unknown): string {
  // Handle standard Error objects
  if (error instanceof Error) {
    return error.message;
  }

  // Handle string errors
  if (typeof error === 'string') {
    return error;
  }

  // Handle objects with a message property (common in API responses)
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === 'string') {
      return message;
    }
  }

  // Fallback for unknown error types
  return 'An unknown error occurred';
}
