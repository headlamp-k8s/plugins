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

import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { SectionBox } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Box, Link } from '@mui/material';
import React from 'react';

export default function Flux404(props: Readonly<{ message: string; docs?: string }>) {
  const { message, docs } = props;
  const { t } = useTranslation();

  // return a box with a message that flux is not installed and a link to the flux installation guide
  return (
    <Box
      // center this box and also wrap it in a white background with some box shadow
      sx={{
        padding: '1rem',
        alignItems: 'center',
        margin: '2rem auto',
        maxWidth: '600px',
      }}
    >
      <h1>{t(message)}</h1>
      <p>
        {t('Follow the')}{' '}
        <Link
          target="_blank"
          rel="noopener noreferrer"
          href={docs ?? 'https://fluxcd.io/docs/installation/'}
        >
          {t('installation guide')}
        </Link>{' '}
        {t('to install flux on your cluster')}
      </p>
    </Box>
  );
}

export function NotSupported(props: { typeName: string }) {
  const { typeName } = props;
  const { t } = useTranslation();
  return (
    <SectionBox title={t(typeName)}>
      <p>{t('Flux installation has no support for {{typeName}}.', { typeName: t(typeName) })}</p>
      <p>
        {t('Follow the')}{' '}
        <Link target="_blank" rel="noopener noreferrer" href="https://fluxcd.io/docs/installation/">
          {t('installation guide')}
        </Link>{' '}
        {t('to support {{typeName}} on your cluster', { typeName: t(typeName) })}
      </p>
    </SectionBox>
  );
}
