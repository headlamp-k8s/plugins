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
import { K8s, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import {
  DateLabel,
  LabelListItem,
  Link,
  NameValueTable,
  NameValueTableRow,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Alert, IconButton, Snackbar, Tooltip } from '@mui/material';
import { Box, CircularProgress, Grid, Link as MuiLink, Typography } from '@mui/material';
import { ReactNode, useState } from 'react';
import { Trans } from 'react-i18next';
import {
  ACMEChallengeSolver,
  ACMEIssuerStatus,
  IssuerReference,
  SecretKeySelector,
} from '../../resources/common';
import { Condition } from '../../resources/common';

interface CopyToClipboardProps {
  text: string;
  maxDisplayLength?: number;
}

export function CopyToClipboard({ text, maxDisplayLength = 30 }: CopyToClipboardProps) {
  const { t } = useTranslation();
  const [showError, setShowError] = useState(false);
  const displayText =
    text.length > maxDisplayLength ? `${text.substring(0, maxDisplayLength)}...` : text;

  return (
    <>
      <div>
        <Tooltip title={text}>
          <span>{displayText}</span>
        </Tooltip>
        <IconButton
          aria-label={t('Copy to clipboard')}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
            } catch (error) {
              console.error('Failed to copy to clipboard:', error);
              setShowError(true);
            }
          }}
        >
          <Icon icon="mdi:content-copy" />
        </IconButton>
      </div>
      <Snackbar open={showError} autoHideDuration={6000} onClose={() => setShowError(false)}>
        <Alert onClose={() => setShowError(false)} severity="error">
          {t('Failed to copy to clipboard')}
        </Alert>
      </Snackbar>
    </>
  );
}

interface IssuerRefProps {
  issuerRef: IssuerReference;
  namespace: string;
}

export function IssuerRef({ issuerRef, namespace }: IssuerRefProps) {
  const { t } = useTranslation();
  // issuerRef can point to an external issuer (for example Google CAS or AWS PCA), which
  // has its own API group and kind. Only cert-manager's own Issuer and ClusterIssuer have
  // pages in this plugin, so other issuers are shown as plain text.
  const isCertManagerGroup = !issuerRef?.group || issuerRef.group === 'cert-manager.io';
  const isIssuer = !issuerRef?.kind || issuerRef.kind === 'Issuer';
  const isClusterIssuer = issuerRef?.kind === 'ClusterIssuer';

  let name: ReactNode = issuerRef?.name;
  if (isCertManagerGroup && isIssuer) {
    name = (
      <Link
        routeName="/cert-manager/issuers/:namespace/:name"
        params={{ name: issuerRef?.name, namespace: namespace }}
      >
        {issuerRef?.name}
      </Link>
    );
  } else if (isCertManagerGroup && isClusterIssuer) {
    name = (
      <Link routeName="/cert-manager/clusterissuers/:name" params={{ name: issuerRef?.name }}>
        {issuerRef?.name}
      </Link>
    );
  }

  return (
    <NameValueTable
      rows={[
        {
          name: t('Name'),
          value: name,
        },
        {
          name: t('Kind'),
          value: issuerRef?.kind,
        },
        {
          name: t('Group'),
          value: issuerRef?.group,
          hide: !issuerRef?.group,
        },
      ]}
    />
  );
}

interface ConditionsTableProps {
  conditions: Condition[];
}

export function ConditionsTable({ conditions }: ConditionsTableProps) {
  const { t } = useTranslation();
  return (
    <SectionBox title={t('Conditions')}>
      <SimpleTable
        columns={[
          {
            label: t('Type'),
            getter: item => item.type,
          },
          {
            label: t('Status'),
            getter: item => item.status,
          },
          {
            label: t('Reason'),
            getter: item => item.reason,
          },
          {
            label: t('Observed Generation'),
            getter: item => item.observedGeneration,
          },
          {
            label: t('Message'),
            getter: item => item.message,
          },
          {
            label: t('Last Transition Time'),
            getter: item => <DateLabel date={item.lastTransitionTime} />,
            sort: (a, b) =>
              new Date(a.lastTransitionTime).getTime() - new Date(b.lastTransitionTime).getTime(),
          },
        ]}
        data={conditions}
      />
    </SectionBox>
  );
}

interface SecretKeySelectorProps {
  selector: SecretKeySelector;
  namespace?: string;
}

export function SecretKeySelectorComponent({ selector, namespace }: SecretKeySelectorProps) {
  const { t } = useTranslation();
  return (
    <NameValueTable
      rows={[
        {
          name: t('Name'),
          value: namespace ? (
            <Link
              routeName={K8s.ResourceClasses.Secret.kind}
              params={{ name: selector.name, namespace }}
            >
              {selector.name}
            </Link>
          ) : (
            selector.name
          ),
        },
        {
          name: t('Key'),
          value: selector.key,
        },
      ]}
    />
  );
}

interface ACMEChallengeSolverProps {
  solver: ACMEChallengeSolver;
  namespace?: string;
}

export function ACMEChallengeSolverComponent({ solver, namespace }: ACMEChallengeSolverProps) {
  const { t } = useTranslation();
  const cloudflareGetter = (item: any) => {
    const thisItem = item?.cloudflare;

    if (!thisItem) {
      return '-';
    }

    const rows: NameValueTableRow[] = [];

    if (thisItem.email) {
      rows.push({
        name: t('Email'),
        value: thisItem.email,
      });
    }

    if (thisItem.apiKeySecretRef) {
      rows.push({
        name: t('API Key Secret'),
        value: (
          <SecretKeySelectorComponent selector={thisItem.apiKeySecretRef} namespace={namespace} />
        ),
      });
    }

    if (thisItem.apiTokenSecretRef) {
      rows.push({
        name: t('API Token Secret'),
        value: (
          <SecretKeySelectorComponent selector={thisItem.apiTokenSecretRef} namespace={namespace} />
        ),
      });
    }

    if (rows.length === 0) {
      return '-';
    }
    return <NameValueTable rows={rows} />;
  };

  const getItemGetter = (key: string) => {
    if (key === 'cloudflare') {
      return cloudflareGetter;
    }

    return (item: any) => {
      const thisItem = item[key];

      if (thisItem === null || thisItem === undefined) {
        return '';
      }

      return thisItem.toString();
    };
  };

  if (solver.http01) {
    const { podTemplate, ...otherIngressFields } = solver.http01.ingress || {};
    const data = {
      ...otherIngressFields,
      // Add podTemplate fields with proper prefixes
      ...(podTemplate?.spec?.nodeSelector && {
        'podTemplate.nodeSelector': JSON.stringify(podTemplate.spec.nodeSelector),
      }),
    };

    return (
      <SimpleTable
        columns={Object.keys(data).map(key => ({
          label: key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1'), // Add spaces before capitals
          getter: getItemGetter(key),
        }))}
        data={[data]}
      />
    );
  }

  if (solver.dns01) {
    return (
      <SimpleTable
        columns={Object.keys(solver.dns01).map(key => ({
          label: key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1'), // Add spaces before capitals
          getter: getItemGetter(key),
        }))}
        data={[solver.dns01]}
      />
    );
  }

  return null;
}

interface ACMEIssuerStatusProps {
  status: ACMEIssuerStatus;
}

export function ACMEIssuerStatusComponent({ status }: ACMEIssuerStatusProps) {
  const { t } = useTranslation();
  return (
    <NameValueTable
      rows={[
        {
          name: t('URI'),
          value: status.uri,
        },
        {
          name: t('Last Registered Email'),
          value: status.lastRegisteredEmail,
        },
        {
          name: t('Last Private Key Hash'),
          value: status.lastPrivateKeyHash,
        },
      ]}
    />
  );
}

interface StringArrayProps {
  items?: string[];
  emptyText?: string;
}

export function StringArray({ items, emptyText }: StringArrayProps) {
  const { t } = useTranslation();
  if (!items?.length) {
    return <span>{emptyText ?? t('None')}</span>;
  }

  return (
    <div>
      {items.map((item, index) => (
        <div key={index} style={{ marginBottom: '10px' }}>
          <LabelListItem labels={[item]} />
        </div>
      ))}
    </div>
  );
}

interface NotInstalledBannerProps {
  isLoading?: boolean;
}

export function NotInstalledBanner({ isLoading = false }: NotInstalledBannerProps) {
  const { t } = useTranslation();
  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" p={2} minHeight="200px">
        <CircularProgress aria-label={t('Checking cert-manager installation status')} />
      </Box>
    );
  }

  return (
    <Box display="flex" justifyContent="center" alignItems="center" p={2} minHeight="200px">
      <Grid container spacing={2} direction="column" justifyContent="center" alignItems="center">
        <Grid item>
          <Typography variant="h5">
            {t(
              "cert-manager was not detected on your cluster. If you haven't already, please install it."
            )}
          </Typography>
        </Grid>
        <Grid item>
          <Typography>
            {/* Keep the sentence in one i18n unit so translators can position the link
                anywhere in the translated string. <2> matches the MuiLink child. */}
            <Trans>
              Learn how to{' '}
              <MuiLink
                href="https://cert-manager.io/docs/installation/"
                target="_blank"
                rel="noopener noreferrer"
              >
                install
              </MuiLink>{' '}
              cert-manager
            </Trans>
          </Typography>
        </Grid>
      </Grid>
    </Box>
  );
}
