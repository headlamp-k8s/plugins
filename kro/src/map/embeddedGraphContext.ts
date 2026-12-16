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

// Tells the plugin's own global Map source whether it is being mounted
// by an embedded detail-page graph rather than by the Map page.
//
// Headlamp's GraphView always appends every plugin-registered map source
// to the sources it is given, and selected sources run their data hooks
// no matter where the view is mounted. Those hooks render inside the
// GraphView, which the embedded sections render, so a context set by
// EmbeddedGraphView reaches them and lets the kro source skip its
// cluster-wide watches there.
import { createContext, useContext } from 'react';

export const EmbeddedGraphContext = createContext(false);

/** True while rendering inside one of the plugin's embedded graphs. */
export function useIsEmbeddedGraph(): boolean {
  return useContext(EmbeddedGraphContext);
}
