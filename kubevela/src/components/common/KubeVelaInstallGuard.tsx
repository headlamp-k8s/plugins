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

import { EmptyContent, Loader, SectionBox } from '@kinvolk/headlamp-plugin/lib/components/common';
import CustomResourceDefinition from '@kinvolk/headlamp-plugin/lib/k8s/crd';
import { Link } from '@mui/material';
import { ReactNode } from 'react';

/** CRD whose presence means KubeVela is installed. */
const APPLICATION_CRD = 'applications.core.oam.dev';
/** KubeVela installation guide linked when it is not installed. */
const INSTALL_DOCS = 'https://kubevela.io/docs/installation/kubernetes/';

/**
 * Renders its children only when KubeVela is installed, checked by
 * fetching the Application CRD. Only a 404 counts as not installed; on
 * other errors, such as missing RBAC, the children are rendered and handle
 * the error themselves.
 *
 * @param props.children - Content to render when KubeVela is installed.
 * @returns The children, a loader, or a pointer to the installation guide.
 */
export default function KubeVelaInstallGuard(props: { children: ReactNode }) {
  const [crd, error] = CustomResourceDefinition.useGet(APPLICATION_CRD);

  if (!crd && !error) {
    return <Loader title="Checking for KubeVela" />;
  }
  if (error?.status === 404) {
    return (
      <SectionBox title="KubeVela is not installed">
        <EmptyContent>
          <>
            This cluster has no {APPLICATION_CRD} API. See the{' '}
            <Link href={INSTALL_DOCS} target="_blank" rel="noopener noreferrer">
              KubeVela installation guide
            </Link>
            .
          </>
        </EmptyContent>
      </SectionBox>
    );
  }
  return <>{props.children}</>;
}
