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

import { Box, Link as MuiLink } from '@mui/material';
import React from 'react';

export default function Link(props: { url: string; wrap?: boolean }) {
  const { url, wrap = false } = props;

  const href = React.useMemo(() => {
    if (url.startsWith('http')) {
      return url;
    }

    // If no protocol is provided, assume https.
    if (!url.includes('://')) {
      return `https://${url}`;
    }

    const githubSSHPrefix = 'ssh://git@';
    if (url.startsWith(githubSSHPrefix)) {
      const githubURL = url.replace(githubSSHPrefix, 'https://');
      return githubURL;
    }

    const ociPrefix = 'oci://';
    if (url.startsWith(ociPrefix)) {
      const githubURL = url.replace(ociPrefix, 'https://');
      return githubURL;
    }

    return url;
  }, [url]);

  if (!url) {
    return null;
  }

  const LinkComponent = () => (
    <MuiLink href={href} target="_blank" rel="noopener noreferrer">
      {url}
    </MuiLink>
  );

  if (wrap) {
    return (
      <Box sx={{ overflowWrap: 'anywhere' }}>
        <LinkComponent />
      </Box>
    );
  }

  return <LinkComponent />;
}
