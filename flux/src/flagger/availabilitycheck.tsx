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

import { K8s, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { Loader } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Box, Link, Typography } from '@mui/material';
import { Trans } from 'react-i18next';

export default function FlaggerAvailabilityCheck({ children }) {
  const { t } = useTranslation();
  const [canary, error] = useCanary();

  if (canary === null && !error) {
    return <Loader title="" />; // Loading state
  }

  if (!canary || error) {
    return (
      <Box
        title={t('Flagger Not Installed')}
        sx={{
          padding: '1rem',
          alignItems: 'center',
          margin: '2rem auto',
          maxWidth: '600px',
        }}
      >
        <h2>{t('Flagger is not installed')}</h2>
        <Typography variant="body1">
          <Trans
            t={t}
            i18nKey="Follow the <guide>installation guide</guide> to install flagger on your cluster"
            components={{
              guide: (
                <Link
                  target="_blank"
                  rel="noopener noreferrer"
                  href="https://docs.flagger.app/install/flagger-install-on-kubernetes"
                />
              ),
            }}
          />
        </Typography>
      </Box>
    );
  }

  return children;
}

export function useCanary() {
  const [canary, error] =
    K8s.ResourceClasses.CustomResourceDefinition.useGet('canaries.flagger.app');
  return [canary, error];
}
