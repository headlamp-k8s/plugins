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

// Minimal Vite ImportMeta augmentation so that import.meta.env compiles
// without pulling in the full vite package as a devDependency.
// See https://vitejs.dev/guide/env-and-mode\#intellisense-for-typescript

interface ImportMetaEnv {
  readonly MODE: string;
  readonly DEV: boolean;
  readonly PROD: boolean;
  [key: string]: unknown;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// desktopApi is injected by @kinvolk/headlamp-plugin in the Electron renderer.
// Modules in ai-common may read from it optionally; declaring it here keeps
// ai-common independent of that package.
interface Window {
  /** Electron process marker exposed in renderer builds. */
  process?: { type?: string };
  /** Headlamp backend port used by local Electron development. */
  headlampBackendPort?: number;
  /** Docker Desktop client marker injected by the host. */
  ddClient?: unknown;
  /** Base path configured for Headlamp deployments. */
  headlampBaseUrl?: string;
  desktopApi?: {
    mcp?: {
      getConfig(): Promise<{
        success: boolean;
        config?: import('./mcp/types').MCPSettings;
        error?: string;
      }>;
      getToolsConfig(): Promise<{
        success: boolean;
        config?: import('./mcp/types').MCPToolsConfig;
        error?: string;
      }>;
    };
  };
}
