type Translate = (key: string) => string;

/**
 * Translates a Kyverno severity. Each key is a literal so that `npm run i18n`
 * can extract it; a translation call with a variable key would be dropped.
 */
export function severityLabel(severity: string, t: Translate): string {
  switch (severity) {
    case 'critical':
      return t('Critical');
    case 'high':
      return t('High');
    case 'medium':
      return t('Medium');
    case 'low':
      return t('Low');
    case 'info':
      return t('Info');
    default:
      return severity;
  }
}
