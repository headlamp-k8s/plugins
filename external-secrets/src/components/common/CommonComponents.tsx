import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import {
  SectionBox,
  SimpleTable,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Box, CircularProgress, Grid, Link as MuiLink, Typography } from '@mui/material';
import { ReactNode } from 'react';
import { Trans } from 'react-i18next';
import { useESOInstalled } from '../../hooks/useESOInstalled';
import { ConditionStatus } from '../../resources/conditions';
import {
  ExternalSecretData,
  ExternalSecretDataFrom,
  formatDataFromRemoteRef,
} from '../../resources/externalSecretTypes';

interface NotInstalledBannerProps {
  isLoading?: boolean;
}

export function NotInstalledBanner({ isLoading = false }: NotInstalledBannerProps) {
  const { t, i18n } = useTranslation();

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" p={2} minHeight="200px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box display="flex" justifyContent="center" alignItems="center" p={2} minHeight="200px">
      <Grid container spacing={2} direction="column" justifyContent="center" alignItems="center">
        <Grid item>
          <Typography variant="h5">
            {t(
              "External Secrets Operator was not detected on your cluster. If you haven't already, please install it."
            )}
          </Typography>
        </Grid>
        <Grid item>
          <Typography>
            {/* Keep the sentence in one i18n unit so translators can place the link
                anywhere in the translated string. <1> matches the Link child. */}
            <Trans t={t} i18n={i18n ?? undefined} i18nKey="external-secrets.learnHowToInstall">
              Learn how to{' '}
              <MuiLink
                href="https://external-secrets.io/latest/introduction/getting-started/"
                target="_blank"
                rel="noopener noreferrer"
              >
                install External Secrets Operator
              </MuiLink>
            </Trans>
          </Typography>
        </Grid>
      </Grid>
    </Box>
  );
}

interface ESOInstallCheckProps {
  children: ReactNode;
}

export function ESOInstallCheck({ children }: ESOInstallCheckProps) {
  const { isESOInstalled, isESOCheckLoading } = useESOInstalled();

  if (isESOCheckLoading) {
    return <NotInstalledBanner isLoading />;
  }

  if (!isESOInstalled) {
    return <NotInstalledBanner />;
  }

  return <>{children}</>;
}

interface ReadyStatusLabelProps {
  /** Undefined when the Ready condition has not been written yet. */
  status?: ConditionStatus;
  reason?: string;
}

export function ReadyStatusLabel({ status, reason }: ReadyStatusLabelProps) {
  const { t } = useTranslation();

  if (status === 'True') {
    return <StatusLabel status="success">{t('Ready')}</StatusLabel>;
  }

  if (status === 'False') {
    return <StatusLabel status="error">{reason || t('Not Ready')}</StatusLabel>;
  }

  return <StatusLabel status="warning">{reason || t('Unknown')}</StatusLabel>;
}

interface SecretDataSectionProps {
  data?: ExternalSecretData[];
  dataFrom?: ExternalSecretDataFrom[];
}

/**
 * Shows how provider entries map onto keys of the target Secret: one row per
 * spec.data entry, plus one row per spec.dataFrom bulk entry.
 */
export function SecretDataSection({ data = [], dataFrom = [] }: SecretDataSectionProps) {
  const { t } = useTranslation();

  const rows = [
    ...data.map(entry => ({
      secretKey: entry.secretKey,
      remoteRef: entry.remoteRef.property
        ? `${entry.remoteRef.key} (${entry.remoteRef.property})`
        : entry.remoteRef.key,
    })),
    ...dataFrom.map(entry => ({
      secretKey: t('(all extracted keys)'),
      remoteRef: formatDataFromRemoteRef(entry, selector =>
        t('tags: {{tags}}', { tags: selector })
      ),
    })),
  ];

  return (
    <SectionBox title={t('Data')}>
      {rows.length === 0 ? (
        <Typography sx={{ py: 2 }} color="textSecondary">
          {t('No data mappings defined.')}
        </Typography>
      ) : (
        <SimpleTable
          columns={[
            {
              label: t('Target Secret Key'),
              getter: row => row.secretKey,
            },
            {
              label: t('Remote Reference'),
              getter: row => row.remoteRef,
            },
          ]}
          data={rows}
        />
      )}
    </SectionBox>
  );
}
