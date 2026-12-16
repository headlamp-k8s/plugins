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

import { useTheme } from '@mui/material/styles';

export interface ThemeColors {
  background: string;
  text: string;
  textSecondary: string;
  border: string;
  inputBg: string;
  inputBorder: string;
  overlay: string;
  chipBg?: string;
  chipText?: string;
}

/**
 * Custom hook to get theme-aware colors that automatically updates when Headlamp theme changes.
 * Supports both light and dark color schemes from Material-UI theme.
 *
 * @returns ThemeColors object with color values for current theme
 *
 * @example
 * ```tsx
 * const colors = useThemeColors();
 * <div style={{ backgroundColor: colors.background, color: colors.text }}>
 *   Content
 * </div>
 * ```
 */
export function useThemeColors(): ThemeColors {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  return {
    background: theme.palette.background.default,
    text: theme.palette.text.primary,
    textSecondary: theme.palette.text.secondary,
    border: theme.palette.divider,
    inputBg: theme.palette.background.paper,
    inputBorder: theme.palette.divider,
    overlay: 'rgba(0,0,0,0.5)',
    chipBg: isDark ? '#3a3a3a' : '#e3f2fd',
    chipText: isDark ? '#90caf9' : '#1976d2',
  };
}
