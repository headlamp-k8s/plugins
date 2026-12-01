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

/** Coordinates asynchronous Holmes health checks so only the latest result is applied. */
export class HolmesHealthRequestGate {
  private currentRequestId = 0;

  /**
   * Starts a new request and invalidates every prior request.
   *
   * @returns Identifier for the new current request.
   */
  begin(): number {
    this.currentRequestId += 1;
    return this.currentRequestId;
  }

  /**
   * Invalidates the current request without starting asynchronous work.
   *
   * @returns No value.
   */
  invalidate(): void {
    this.currentRequestId += 1;
  }

  /**
   * Checks whether a request may still update UI state.
   *
   * @param requestId - Identifier returned by {@link begin}.
   * @returns Whether the request is still the most recently started request.
   */
  isCurrent(requestId: number): boolean {
    return this.currentRequestId === requestId;
  }
}
