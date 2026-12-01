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

/** Props shared by Tinkerbell detail pages and map node detail panels. */
export interface TinkerbellDetailProps {
  /** Resource name to render when the detail view is opened outside a route. */
  name?: string;
  /** Resource namespace to render when the detail view is opened outside a route. */
  namespace?: string;
  /** Cluster name used by Headlamp when rendering a map node detail panel. */
  cluster?: string;
}
