import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CertificateDetail } from './Detail';

let mockItem: any;

vi.mock('react-router-dom', () => ({
  useParams: () => ({ name: 'denied-request-cert', namespace: 'cm-demo' }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: { ResourceClasses: { Secret: { kind: 'Secret' } } },
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../../resources/certificate', () => ({
  Certificate: class {},
}));

vi.mock('@kinvolk/headlamp-plugin/lib/Utils', () => ({
  localeDate: (date: string) => `formatted-${date}`,
}));

type Row = { name: string; value?: React.ReactNode; hide?: boolean };

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  DetailsGrid: ({ extraSections }: { extraSections: (item: any) => any[] }) => (
    <div>
      {extraSections(mockItem).map((section: { id: string; section: React.ReactNode }) => (
        <div key={section.id}>{section.section}</div>
      ))}
    </div>
  ),
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  NameValueTable: ({ rows }: { rows: Row[] }) => (
    <dl>
      {rows
        .filter(row => !row.hide)
        .map(row => (
          <div key={row.name}>
            <dt>{row.name}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
    </dl>
  ),
  SectionBox: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section aria-label={title}>{children}</section>
  ),
}));

vi.mock('../../hooks/useCertManagerInstalled', () => ({
  useCertManagerInstalled: () => ({ isManagerInstalled: true, isCertManagerCheckLoading: false }),
}));

vi.mock('../common/CommonComponents', () => ({
  ConditionsTable: ({ conditions }: { conditions: { type: string; reason: string }[] }) => (
    <ul aria-label="Conditions">
      {conditions.map(condition => (
        <li key={condition.type}>{`${condition.type}: ${condition.reason}`}</li>
      ))}
    </ul>
  ),
  IssuerRef: () => null,
  NotInstalledBanner: () => null,
  StringArray: () => null,
}));

vi.mock('./CertificateExpiryLabel', () => ({
  CertificateExpiryLabel: () => null,
}));

function certificate(status: any) {
  return {
    metadata: { name: 'denied-request-cert', namespace: 'cm-demo' },
    spec: { secretName: 'denied-request-cert-tls' },
    status,
  };
}

describe('CertificateDetail', () => {
  it('shows the conditions and failure details of a failed certificate', () => {
    mockItem = certificate({
      conditions: [
        { type: 'Ready', status: 'False', reason: 'DoesNotExist' },
        { type: 'Issuing', status: 'False', reason: 'PolicyDenied' },
      ],
      lastFailureTime: '2026-11-30T14:40:31Z',
      failedIssuanceAttempts: 1,
    });
    render(<CertificateDetail />);

    expect(screen.getByText('Issuing: PolicyDenied')).toBeTruthy();
    expect(screen.getByText('Ready: DoesNotExist')).toBeTruthy();
    expect(screen.getByText('Last Failure Time')).toBeTruthy();
    expect(screen.getByText('formatted-2026-11-30T14:40:31Z')).toBeTruthy();
    expect(screen.getByText('Failed Issuance Attempts')).toBeTruthy();
  });

  it('hides the failure rows and the conditions section when they are not set', () => {
    mockItem = certificate({ conditions: [] });
    render(<CertificateDetail />);

    expect(screen.getByText('Renewal Time')).toBeTruthy();
    expect(screen.queryByText('Last Failure Time')).toBeNull();
    expect(screen.queryByText('Failed Issuance Attempts')).toBeNull();
    expect(screen.queryByLabelText('Conditions')).toBeNull();
  });
});
