import { cleanup, render, screen, within } from '@testing-library/react';
import React, { ReactNode } from 'react';
import { generatePath, MemoryRouter, Route } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FluxImageAutomationDetailView,
  imageRepositoryLink,
  ImageRepositoryRefResource,
  policyNameLink,
} from './ImageAutomationSingle';

const IMAGE_ROUTE_PATH = '/flux/image/:pluralName/:namespace/:name';

const mockUseGetImagePolicy = vi.fn();
const mockUseGetImageRepository = vi.fn();
const mockUseGetImageUpdateAutomation = vi.fn();

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, string | number>) => {
      if (!options) {
        return key;
      }
      return key.replace(/\{\{(\w+)\}\}/g, (_, token: string) =>
        options[token] !== undefined ? String(options[token]) : ''
      );
    },
  }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  ConditionsTable: () => <div data-testid="conditions-table" />,
  Link: (props: {
    routeName: string;
    params: Record<string, string | undefined>;
    children: ReactNode;
  }) => {
    if (props.routeName !== 'image') {
      throw new Error(`Unexpected routeName: ${props.routeName}`);
    }
    const href = generatePath(
      IMAGE_ROUTE_PATH,
      props.params as { pluralName: string; namespace: string; name: string }
    );
    return (
      <a data-testid="headlamp-link" href={href}>
        {props.children}
      </a>
    );
  },
  MainInfoSection: (props: {
    resource: { metadata?: { name?: string } } | null;
    extraInfo?: Array<{ name: string; value: ReactNode }>;
    actions?: ReactNode[];
  }) => (
    <section data-testid="main-info-section">
      <div data-testid="resource-state">{props.resource ? 'loaded' : 'loading'}</div>
      <div data-testid="main-actions">{React.Children.toArray(props.actions)}</div>
      <dl>
        {(props.extraInfo ?? []).map((row, index) => (
          <div key={`${row.name}-${index}`} data-testid={`extra-info-${row.name}`}>
            <dt>{row.name}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  ),
  SectionBox: (props: { title?: ReactNode; children: ReactNode }) => (
    <section aria-label={typeof props.title === 'string' ? props.title : undefined}>
      <h2>{props.title}</h2>
      {props.children}
    </section>
  ),
  Table: (props: {
    data?: unknown[];
    columns: Array<{
      header: string;
      accessorFn?: (item: unknown) => ReactNode;
      Cell?: (args: { cell: { getValue: () => unknown } }) => ReactNode;
    }>;
  }) => (
    <table>
      <thead>
        <tr>
          {props.columns.map(column => (
            <th key={column.header}>{column.header}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(props.data ?? []).map((item, rowIndex) => (
          <tr key={rowIndex}>
            {props.columns.map(column => {
              const value = column.accessorFn ? column.accessorFn(item) : undefined;
              return (
                <td key={column.header}>
                  {column.Cell ? column.Cell({ cell: { getValue: () => value } }) : value}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}));

vi.mock('@monaco-editor/react', () => ({
  default: (props: { value?: string }) => <pre data-testid="monaco-editor">{props.value}</pre>,
}));

vi.mock('../common/Resources', () => ({
  ImagePolicy: {
    kind: 'ImagePolicy',
    pluralName: 'imagepolicies',
    useGet: (...args: unknown[]) => mockUseGetImagePolicy(...args),
  },
  ImageRepository: {
    kind: 'ImageRepository',
    pluralName: 'imagerepositories',
    useGet: (...args: unknown[]) => mockUseGetImageRepository(...args),
  },
  ImageUpdateAutomation: {
    kind: 'ImageUpdateAutomation',
    pluralName: 'imageupdateautomations',
    useGet: (...args: unknown[]) => mockUseGetImageUpdateAutomation(...args),
  },
}));

vi.mock('../helpers/index', () => ({
  ObjectEvents: () => <div data-testid="object-events" />,
}));

vi.mock('../actions/index', () => ({
  ResumeAction: () => <button type="button">Resume</button>,
  SuspendAction: () => <button type="button">Suspend</button>,
  SyncAction: () => <button type="button">Sync</button>,
}));

vi.mock('../common/StatusLabel', () => ({
  default: () => <span data-testid="status-label">Ready</span>,
}));

vi.mock('../common/RemainingTimeDisplay', () => ({
  default: () => <span data-testid="remaining-time">In 5m</span>,
}));

function renderDetailView(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Route path={IMAGE_ROUTE_PATH}>
        <FluxImageAutomationDetailView />
      </Route>
    </MemoryRouter>
  );
}

beforeEach(() => {
  mockUseGetImagePolicy.mockReset().mockReturnValue([null, null]);
  mockUseGetImageRepository.mockReset().mockReturnValue([null, null]);
  mockUseGetImageUpdateAutomation.mockReset().mockReturnValue([null, null]);
});

afterEach(() => {
  cleanup();
});

describe('imageRepositoryLink', () => {
  it('renders a HeadlampLink with explicit namespace and imagerepositories route', () => {
    const resource: ImageRepositoryRefResource = {
      jsonData: {
        spec: {
          imageRepositoryRef: {
            name: 'podinfo',
            namespace: 'custom-ns',
          },
        },
        metadata: {
          namespace: 'default',
        },
      },
    };

    const result = imageRepositoryLink(resource);
    expect(React.isValidElement(result)).toBe(true);

    const link = result as React.ReactElement<{
      routeName: string;
      params: { name: string; namespace: string; pluralName: string };
      children: React.ReactNode;
    }>;
    expect(link.props.routeName).toBe('image');
    expect(link.props.params).toEqual({
      name: 'podinfo',
      namespace: 'custom-ns',
      pluralName: 'imagerepositories',
    });
    expect(link.props.children).toBe('podinfo');
  });

  it('renders a HeadlampLink falling back to metadata.namespace when ref namespace is omitted', () => {
    const resource: ImageRepositoryRefResource = {
      jsonData: {
        spec: {
          imageRepositoryRef: {
            name: 'podinfo',
          },
        },
        metadata: {
          namespace: 'flux-system',
        },
      },
    };

    const result = imageRepositoryLink(resource);
    expect(React.isValidElement(result)).toBe(true);

    const link = result as React.ReactElement<{
      routeName: string;
      params: { name: string; namespace: string; pluralName: string };
      children: React.ReactNode;
    }>;
    expect(link.props.routeName).toBe('image');
    expect(link.props.params).toEqual({
      name: 'podinfo',
      namespace: 'flux-system',
      pluralName: 'imagerepositories',
    });
    expect(link.props.children).toBe('podinfo');
  });

  it('falls back to metadata.namespace when ref namespace is empty string', () => {
    const resource: ImageRepositoryRefResource = {
      jsonData: {
        spec: {
          imageRepositoryRef: {
            name: 'podinfo',
            namespace: '',
          },
        },
        metadata: {
          namespace: 'flux-system',
        },
      },
    };

    const result = imageRepositoryLink(resource);
    expect(React.isValidElement(result)).toBe(true);

    const link = result as React.ReactElement<{
      params: { name: string; namespace: string; pluralName: string };
    }>;
    expect(link.props.params).toEqual({
      name: 'podinfo',
      namespace: 'flux-system',
      pluralName: 'imagerepositories',
    });
  });

  it('renders a HeadlampLink falling back to top-level metadata.namespace when jsonData metadata is missing', () => {
    const resource: ImageRepositoryRefResource = {
      jsonData: {
        spec: {
          imageRepositoryRef: {
            name: 'podinfo',
          },
        },
      },
      metadata: {
        namespace: 'fallback-ns',
      },
    };

    const result = imageRepositoryLink(resource);
    expect(React.isValidElement(result)).toBe(true);

    const link = result as React.ReactElement<{
      routeName: string;
      params: { name: string; namespace: string; pluralName: string };
    }>;
    expect(link.props.params).toEqual({
      name: 'podinfo',
      namespace: 'fallback-ns',
      pluralName: 'imagerepositories',
    });
  });

  it('renders plain text name when both ref namespace and metadata namespace are missing', () => {
    const resource: ImageRepositoryRefResource = {
      jsonData: {
        spec: {
          imageRepositoryRef: {
            name: 'cluster-scoped-repo',
          },
        },
      },
    };

    const result = imageRepositoryLink(resource);
    expect(React.isValidElement(result)).toBe(false);
    expect(result).toBe('cluster-scoped-repo');
  });

  it('renders plain text name when ref namespace is empty string and metadata namespace is missing', () => {
    const resource: ImageRepositoryRefResource = {
      jsonData: {
        spec: {
          imageRepositoryRef: {
            name: 'cluster-scoped-repo',
            namespace: '',
          },
        },
      },
    };

    const result = imageRepositoryLink(resource);
    expect(React.isValidElement(result)).toBe(false);
    expect(result).toBe('cluster-scoped-repo');
  });

  it('renders plain text name when ref namespace is whitespace only', () => {
    const resource: ImageRepositoryRefResource = {
      jsonData: {
        spec: {
          imageRepositoryRef: {
            name: 'podinfo',
            namespace: '   ',
          },
        },
        metadata: {
          namespace: 'flux-system',
        },
      },
    };

    const result = imageRepositoryLink(resource);
    expect(React.isValidElement(result)).toBe(false);
    expect(result).toBe('podinfo');
  });

  it('renders fallback "-" when repository name is missing, empty, or whitespace only', () => {
    expect(
      imageRepositoryLink({
        jsonData: {
          spec: { imageRepositoryRef: { namespace: 'flux-system' } },
        },
      })
    ).toBe('-');
    expect(
      imageRepositoryLink({
        jsonData: {
          spec: { imageRepositoryRef: { name: '', namespace: 'flux-system' } },
        },
      })
    ).toBe('-');
    expect(
      imageRepositoryLink({
        jsonData: {
          spec: { imageRepositoryRef: { name: '   ', namespace: 'flux-system' } },
        },
      })
    ).toBe('-');
  });

  it('renders fallback "-" when imageRepositoryRef, spec, jsonData, or resource is missing or null', () => {
    expect(imageRepositoryLink({ jsonData: { spec: {} } })).toBe('-');
    expect(imageRepositoryLink({ jsonData: { spec: { imageRepositoryRef: null } } })).toBe('-');
    expect(imageRepositoryLink({ jsonData: { spec: null } })).toBe('-');
    expect(imageRepositoryLink({ jsonData: {} })).toBe('-');
    expect(imageRepositoryLink({ jsonData: null })).toBe('-');
    expect(imageRepositoryLink(undefined)).toBe('-');
    expect(imageRepositoryLink(null)).toBe('-');
  });
});

describe('policyNameLink', () => {
  it('renders a HeadlampLink with name, namespace, and imagepolicies route', () => {
    const result = policyNameLink('latest-semver', 'flux-system');
    expect(React.isValidElement(result)).toBe(true);

    const link = result as React.ReactElement<{
      routeName: string;
      params: { name: string; namespace: string; pluralName: string };
      children: React.ReactNode;
    }>;
    expect(link.props.routeName).toBe('image');
    expect(link.props.params).toEqual({
      name: 'latest-semver',
      namespace: 'flux-system',
      pluralName: 'imagepolicies',
    });
    expect(link.props.children).toBe('latest-semver');
  });

  it('renders plain text policy name when namespace is undefined, empty, or whitespace only', () => {
    expect(policyNameLink('latest-semver', undefined)).toBe('latest-semver');
    expect(policyNameLink('latest-semver', '')).toBe('latest-semver');
    expect(policyNameLink('latest-semver', '   ')).toBe('latest-semver');
  });

  it('renders fallback "-" when policy name is undefined, empty, or whitespace only', () => {
    expect(policyNameLink(undefined, 'flux-system')).toBe('-');
    expect(policyNameLink('', 'flux-system')).toBe('-');
    expect(policyNameLink('   ', 'flux-system')).toBe('-');
    expect(policyNameLink(undefined, undefined)).toBe('-');
  });
});

describe('FluxImageAutomationDetailView rendering', () => {
  it('renders ImagePolicy with valid ImageRepository link and omits actions', () => {
    mockUseGetImagePolicy.mockReturnValue([
      {
        jsonData: {
          kind: 'ImagePolicy',
          metadata: { name: 'podinfo-policy', namespace: 'flux-system' },
          spec: {
            imageRepositoryRef: { name: 'podinfo', namespace: 'custom-ns' },
            policy: { semver: { range: '6.x.x' } },
          },
        },
      },
      null,
    ]);

    renderDetailView('/flux/image/imagepolicies/flux-system/podinfo-policy');

    const repoRow = screen.getByTestId('extra-info-Image Repository');
    const link = within(repoRow).getByTestId('headlamp-link');
    expect(link.getAttribute('href')).toBe('/flux/image/imagerepositories/custom-ns/podinfo');
    expect(link.textContent).toBe('podinfo');
    expect(screen.getByTestId('monaco-editor').textContent).toContain('semver:');
    expect(within(screen.getByTestId('main-actions')).queryAllByRole('button')).toHaveLength(0);
  });

  it('renders ImagePolicy with missing spec without crashing or generating links', () => {
    mockUseGetImagePolicy.mockReturnValue([
      {
        jsonData: {
          kind: 'ImagePolicy',
          metadata: { name: 'missing-spec-policy', namespace: 'flux-system' },
        },
      },
      null,
    ]);

    renderDetailView('/flux/image/imagepolicies/flux-system/missing-spec-policy');

    const repoRow = screen.getByTestId('extra-info-Image Repository');
    expect(within(repoRow).queryByRole('link')).toBeNull();
    expect(within(repoRow).getByText('-')).toBeTruthy();
    expect(screen.queryByTestId('monaco-editor')).toBeNull();
  });

  it('renders ImagePolicy with missing imageRepositoryRef and missing metadata safely', () => {
    mockUseGetImagePolicy.mockReturnValue([
      {
        jsonData: {
          kind: 'ImagePolicy',
          spec: {},
        },
      },
      null,
    ]);

    renderDetailView('/flux/image/imagepolicies/flux-system/missing-ref-policy');

    const repoRow = screen.getByTestId('extra-info-Image Repository');
    expect(within(repoRow).queryByRole('link')).toBeNull();
    expect(within(repoRow).getByText('-')).toBeTruthy();
  });

  it('falls back to metadata.namespace in rendered ImagePolicy link and stays plain text when both namespaces are missing', () => {
    mockUseGetImagePolicy.mockReturnValue([
      {
        jsonData: {
          kind: 'ImagePolicy',
          metadata: { name: 'fallback-policy', namespace: 'flux-system' },
          spec: { imageRepositoryRef: { name: 'podinfo' } },
        },
      },
      null,
    ]);

    const { unmount } = renderDetailView('/flux/image/imagepolicies/flux-system/fallback-policy');
    expect(
      within(screen.getByTestId('extra-info-Image Repository'))
        .getByTestId('headlamp-link')
        .getAttribute('href')
    ).toBe('/flux/image/imagerepositories/flux-system/podinfo');
    unmount();

    mockUseGetImagePolicy.mockReturnValue([
      {
        jsonData: {
          kind: 'ImagePolicy',
          spec: { imageRepositoryRef: { name: 'podinfo' } },
        },
      },
      null,
    ]);

    renderDetailView('/flux/image/imagepolicies/flux-system/no-ns-policy');
    const repoRow = screen.getByTestId('extra-info-Image Repository');
    expect(within(repoRow).queryByRole('link')).toBeNull();
    expect(within(repoRow).getByText('podinfo')).toBeTruthy();
  });

  it('renders ImageRepository with missing spec and missing interval without crashing in Link', () => {
    mockUseGetImageRepository.mockReturnValue([
      {
        jsonData: {
          kind: 'ImageRepository',
          metadata: { name: 'missing-spec-repo', namespace: 'flux-system' },
        },
      },
      null,
    ]);

    renderDetailView('/flux/image/imagerepositories/flux-system/missing-spec-repo');

    expect(within(screen.getByTestId('extra-info-Image')).getByText('-')).toBeTruthy();
    expect(within(screen.getByTestId('extra-info-Suspend')).getByText('False')).toBeTruthy();
    expect(screen.queryByTestId('extra-info-Interval')).toBeNull();
    expect(screen.getByTestId('remaining-time')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sync' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Suspend' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy();
  });

  it('renders ImageRepository with valid spec.image and interval', () => {
    mockUseGetImageRepository.mockReturnValue([
      {
        jsonData: {
          kind: 'ImageRepository',
          metadata: { name: 'podinfo', namespace: 'flux-system' },
          spec: {
            image: 'ghcr.io/stefanprodan/podinfo',
            interval: '5m',
          },
          status: {
            lastScanResult: {
              tagCount: 2,
              latestTags: ['6.9.0', '6.9.1'],
            },
          },
        },
      },
      null,
    ]);

    renderDetailView('/flux/image/imagerepositories/flux-system/podinfo');

    const imageLink = within(screen.getByTestId('extra-info-Image')).getByRole('link');
    expect(imageLink.getAttribute('href')).toBe('https://ghcr.io/stefanprodan/podinfo');
    expect(within(screen.getByTestId('extra-info-Interval')).getByText('5m')).toBeTruthy();
    expect(screen.getByText('2 fetched tags')).toBeTruthy();
    expect(screen.getByText('6.9.1')).toBeTruthy();
  });

  it('renders ImageUpdateAutomation Policies links when metadata.namespace is present and handles missing fields', () => {
    mockUseGetImageUpdateAutomation.mockReturnValue([
      {
        jsonData: {
          kind: 'ImageUpdateAutomation',
          metadata: { name: 'podinfo-auto', namespace: 'flux-system' },
          status: {
            observedPolicies: {
              'podinfo-policy': {
                name: 'ghcr.io/stefanprodan/podinfo',
                tag: '6.9.1',
              },
              'incomplete-policy': {},
              'null-policy': null,
              '': {
                name: 'ghcr.io/stefanprodan/empty-key',
                tag: '1.0.0',
              },
            },
          },
        },
      },
      null,
    ]);

    renderDetailView('/flux/image/imageupdateautomations/flux-system/podinfo-auto');

    expect(screen.queryByTestId('extra-info-Interval')).toBeNull();
    const policiesSection = screen.getByRole('region', { name: 'Policies' });
    const rows = within(policiesSection).getAllByRole('row');
    expect(rows).toHaveLength(5);

    const validLink = within(rows[1]).getByTestId('headlamp-link');
    expect(validLink.getAttribute('href')).toBe(
      '/flux/image/imagepolicies/flux-system/podinfo-policy'
    );
    expect(within(rows[1]).getByText('ghcr.io/stefanprodan/podinfo')).toBeTruthy();
    expect(within(rows[1]).getByText('6.9.1')).toBeTruthy();

    expect(within(rows[2]).getByTestId('headlamp-link').getAttribute('href')).toBe(
      '/flux/image/imagepolicies/flux-system/incomplete-policy'
    );
    expect(within(rows[3]).getByTestId('headlamp-link').getAttribute('href')).toBe(
      '/flux/image/imagepolicies/flux-system/null-policy'
    );
    expect(within(rows[4]).queryByRole('link')).toBeNull();
    expect(within(rows[4]).getByText('-')).toBeTruthy();
    expect(within(rows[4]).getByText('ghcr.io/stefanprodan/empty-key')).toBeTruthy();
    expect(within(rows[4]).getByText('1.0.0')).toBeTruthy();
  });

  it('renders Policies as plain text without links when ImageUpdateAutomation metadata is missing', () => {
    mockUseGetImageUpdateAutomation.mockReturnValue([
      {
        jsonData: {
          kind: 'ImageUpdateAutomation',
          status: {
            observedPolicies: {
              'podinfo-policy': {
                name: 'ghcr.io/stefanprodan/podinfo',
                tag: '6.9.1',
              },
            },
          },
        },
      },
      null,
    ]);

    renderDetailView('/flux/image/imageupdateautomations/flux-system/no-metadata-auto');

    const policiesSection = screen.getByRole('region', { name: 'Policies' });
    expect(within(policiesSection).queryByRole('link')).toBeNull();
    expect(within(policiesSection).getByText('podinfo-policy')).toBeTruthy();
    expect(within(policiesSection).getByText('ghcr.io/stefanprodan/podinfo')).toBeTruthy();
  });

  it('handles null resource loading state without crashing', () => {
    mockUseGetImagePolicy.mockReturnValue([null, null]);

    renderDetailView('/flux/image/imagepolicies/flux-system/loading-policy');

    expect(screen.getByTestId('resource-state').textContent).toBe('loading');
    expect(screen.getByTestId('conditions-table')).toBeTruthy();
    expect(screen.getByTestId('object-events')).toBeTruthy();
  });

  it('handles resource object missing jsonData without crashing or rendering bogus Suspend info', () => {
    mockUseGetImageUpdateAutomation.mockReturnValue([{}, null]);

    renderDetailView('/flux/image/imageupdateautomations/flux-system/empty-object-auto');

    expect(screen.getByTestId('extra-info-Status')).toBeTruthy();
    expect(screen.queryByTestId('extra-info-Suspend')).toBeNull();
    expect(screen.queryByTestId('extra-info-Interval')).toBeNull();
  });

  it('renders Flux404 for unknown pluralName', () => {
    renderDetailView('/flux/image/unknownresources/flux-system/demo');

    expect(screen.getByText('Unknown type unknownresources')).toBeTruthy();
  });
});
