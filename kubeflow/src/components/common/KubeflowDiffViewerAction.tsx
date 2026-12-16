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

import { Icon } from '@iconify/react';
import { Activity } from '@kinvolk/headlamp-plugin/lib';
import { ActionButton } from '@kinvolk/headlamp-plugin/lib/components/common';
import { DiffEditor } from '@monaco-editor/react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';

/**
 * Props for the KubeflowDiffViewer component and its launch actions.
 * @see {@link https://microsoft.github.io/monaco-editor/ Monaco Editor}
 */
export interface KubeflowDiffViewerProps {
  /** The title displayed in the viewer header and tab. */
  title: string;
  /** The original string content (e.g., previous version). */
  original: string;
  /** The modified string content (e.g., latest version). */
  modified: string;
  /** The label displayed above the original content pane. */
  originalLabel: string;
  /** The label displayed above the modified content pane. */
  modifiedLabel: string;
  /** The language used for syntax highlighting (default: 'yaml'). */
  language?: string;
  /** Optional ID for the Headlamp Activity to prevent opening duplicate tabs. */
  activityId?: string;
}

/**
 * Component that renders a Monaco diff viewer.
 * Designed to be launched via Activity.launch().
 */
export function KubeflowDiffViewer({
  title,
  original,
  modified,
  originalLabel,
  modifiedLabel,
  language = 'yaml',
}: KubeflowDiffViewerProps) {
  const theme = useTheme();

  return (
    <Box sx={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ px: 3, py: 1, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h6" sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
      </Box>
      <Box sx={{ p: 3, flexGrow: 1, minHeight: 0 }}>
        <Grid container spacing={2} sx={{ mb: 1 }}>
          <Grid item xs={6}>
            <Typography variant="subtitle2" sx={{ color: 'text.secondary', fontWeight: 600 }}>
              {originalLabel}
            </Typography>
          </Grid>
          <Grid item xs={6}>
            <Typography variant="subtitle2" sx={{ color: 'text.secondary', fontWeight: 600 }}>
              {modifiedLabel}
            </Typography>
          </Grid>
        </Grid>
        <Box sx={{ height: 'calc(100% - 40px)', width: '100%' }}>
          <DiffEditor
            original={original}
            modified={modified}
            language={language}
            theme={theme.palette.mode === 'dark' ? 'vs-dark' : 'light'}
            options={{
              readOnly: true,
              renderSideBySide: true,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        </Box>
      </Box>
    </Box>
  );
}

/**
 * Launches a full-screen diff viewer in a new Headlamp tab/activity.
 */
export function launchKubeflowDiffViewer(props: KubeflowDiffViewerProps) {
  const defaultId = `diff-viewer-${props.title.replace(/\s+/g, '-').toLowerCase()}`;
  Activity.launch({
    id: props.activityId || defaultId,
    title: props.title,
    icon: <Icon icon="mdi:compare" width="100%" height="100%" />,
    location: 'full',
    content: <KubeflowDiffViewer {...props} />,
  });
}

/**
 * Renders an action that opens a read-only Monaco diff viewer in a new tab.
 */
export function KubeflowDiffViewerAction(props: KubeflowDiffViewerProps) {
  return (
    <ActionButton
      description={props.title}
      icon="mdi:compare"
      onClick={() => launchKubeflowDiffViewer(props)}
    />
  );
}
