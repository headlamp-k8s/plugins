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

import { Box, Chip, Typography } from '@mui/material';
import React from 'react';
import { useTranslation } from 'react-i18next';

export interface PromptSuggestion {
  /** Localized text displayed to the user. */
  label: string;
  /** Canonical prompt sent to the model. */
  prompt: string;
}

/** Props for {@link PromptSuggestions}. */
export interface PromptSuggestionsProps {
  /** Suggested prompts to show as chips. */
  suggestions: PromptSuggestion[];
  /** Current API error, if one should influence the suggestion UI. */
  apiError: string | null;
  /** Whether suggestions are still being fetched. */
  loading: boolean;
  /** Called when a suggestion is inserted into the prompt input. */
  onPromptSelect: (suggestion: PromptSuggestion) => void;
  /** @deprecated Suggestions now insert a draft for review rather than sending immediately. */
  onPromptSend: (suggestion: PromptSuggestion) => void;
  /** Clears any displayed error before resending a prompt. */
  onErrorClear: () => void;
}

/**
 * Renders selectable prompt chips and accessible send actions.
 *
 * @param props - Suggestions, request state, and selection/send callbacks.
 * @returns Suggestion controls, guidance, or nothing while loading.
 */
export function PromptSuggestions({
  suggestions,
  apiError,
  loading,
  onPromptSelect,
  onErrorClear,
}: PromptSuggestionsProps): React.ReactElement | null {
  const { t } = useTranslation();
  if (loading) {
    return null;
  }
  const hasContentFilterError = apiError?.toLowerCase().includes('content filter') ?? false;

  return (
    <Box>
      {/* Show error message when there was a content filter error */}
      {hasContentFilterError && (
        <Typography variant="caption" color="error" sx={{ display: 'block', mb: 1 }}>
          {t('Try one of these safe Kubernetes questions instead:')}
        </Typography>
      )}

      {/* Regular suggestions (used for both normal and content filter error cases) */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }} mb={1}>
        {suggestions.map((suggestion, index) => (
          <Box
            key={`${suggestion.prompt}-${index}`}
            sx={{ display: 'inline-flex', alignItems: 'center' }}
          >
            <Chip
              label={suggestion.label}
              size="small"
              variant="outlined"
              color="primary"
              onClick={() => {
                if (hasContentFilterError) onErrorClear();
                onPromptSelect(suggestion);
              }}
              sx={{
                height: 'auto',
                '& .MuiChip-label': {
                  whiteSpace: 'normal',
                  wordWrap: 'break-word',
                  textAlign: 'left',
                  display: 'block',
                  padding: '4px 8px',
                  minHeight: '16px',
                  fontSize: '0.92em',
                },
              }}
            />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
