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

import { PlaceholderPage } from './PlaceholderPage';

/**
 * Renders the Tinkerbell overview placeholder page.
 */
export function TinkerbellOverview() {
  return (
    <PlaceholderPage
      title="Tinkerbell Overview"
      description="This page will summarize bare metal provisioning health across Tinkerbell resources."
      plannedItems={[
        'Hardware totals and state summary',
        'Workflow status summary',
        'Template count and parse status summary',
        'Recent provisioning workflows',
      ]}
    />
  );
}
