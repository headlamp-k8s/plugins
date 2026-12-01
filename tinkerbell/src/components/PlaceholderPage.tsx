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

import { SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, Typography } from '@mui/material';

/** Props used to render a temporary page while a full view is being built. */
interface PlaceholderPageProps {
  /** Page title shown in the Headlamp section header. */
  title: string;

  /** Short explanation of what the future page will show. */
  description: string;

  /** Planned capabilities listed on the placeholder page. */
  plannedItems: string[];
}

/**
 * Renders a simple Headlamp placeholder page for routes that are scaffolded
 * before their full list or detail implementation exists.
 *
 * @param props - Placeholder text and planned page capabilities.
 */
export function PlaceholderPage({ title, description, plannedItems }: PlaceholderPageProps) {
  return (
    <SectionBox title={title}>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Typography>{description}</Typography>
        <Box component="ul" sx={{ margin: 0, paddingLeft: 3 }}>
          {plannedItems.map(item => (
            <Typography component="li" key={item}>
              {item}
            </Typography>
          ))}
        </Box>
      </Box>
    </SectionBox>
  );
}
