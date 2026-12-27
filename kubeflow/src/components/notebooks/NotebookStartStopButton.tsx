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

import { clusterAction, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import {
  ActionButton,
  AuthVisible,
  ConfirmDialog,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import React from 'react';
import { useLocation } from 'react-router-dom';
import { NotebookClass } from '../../resources/notebook';

/**
 * Renders the start or stop action for a Notebook with confirmation.
 */
export function NotebookStartStopButton({ item }: { item: NotebookClass }) {
  const { t } = useTranslation();
  const location = useLocation();
  const [open, setOpen] = React.useState(false);

  const name = item.metadata.name;
  const stopped = item.stopped;

  function handleConfirm() {
    clusterAction(() => (stopped ? item.start() : item.stop()), {
      startMessage: stopped
        ? t('Starting notebook {{name}}...', { name })
        : t('Stopping notebook {{name}}...', { name }),
      cancelledMessage: stopped
        ? t('Cancelled starting notebook {{name}}.', { name })
        : t('Cancelled stopping notebook {{name}}.', { name }),
      successMessage: stopped
        ? t('Requested start of notebook {{name}}.', { name })
        : t('Requested stop of notebook {{name}}.', { name }),
      errorMessage: stopped
        ? t('Failed to start notebook {{name}}.', { name })
        : t('Failed to stop notebook {{name}}.', { name }),
      cancelUrl: location.pathname,
      startUrl: location.pathname,
      errorUrl: location.pathname,
    });
    setOpen(false);
  }

  return (
    <AuthVisible item={item} authVerb="patch">
      <ActionButton
        description={stopped ? t('Start') : t('Stop')}
        icon={stopped ? 'mdi:play-circle-outline' : 'mdi:stop-circle-outline'}
        onClick={() => setOpen(true)}
      />
      <ConfirmDialog
        open={open}
        title={stopped ? t('Start notebook') : t('Stop notebook')}
        description={
          stopped
            ? t('Are you sure you want to start notebook {{name}}?', { name })
            : t(
                'Are you sure you want to stop notebook {{name}}? Its pod is removed, and anything not saved to a persistent volume is lost.',
                { name }
              )
        }
        handleClose={() => setOpen(false)}
        confirmLabel={stopped ? t('Start') : t('Stop')}
        onConfirm={handleConfirm}
      />
    </AuthVisible>
  );
}
