import { localeDate } from '@kinvolk/headlamp-plugin/lib/Utils';
import { CertManagerCertificate } from '../../resources/certificate';

/**
 * Rows for the Status section that explain a failed issuance.
 * cert-manager only sets these fields after an issuance attempt fails and
 * clears them once the certificate is issued, so the rows are hidden otherwise.
 */
export function failureRows(
  status: CertManagerCertificate['status'] | undefined,
  t: (key: string) => string
) {
  return [
    {
      name: t('Last Failure Time'),
      value: status?.lastFailureTime ? localeDate(status.lastFailureTime) : '',
      hide: !status?.lastFailureTime,
    },
    {
      name: t('Failed Issuance Attempts'),
      value: status?.failedIssuanceAttempts?.toString() ?? '',
      hide: !status?.failedIssuanceAttempts,
    },
  ];
}
