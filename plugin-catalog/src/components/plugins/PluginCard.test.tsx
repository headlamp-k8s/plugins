import '@testing-library/jest-dom/vitest';
import { cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginPackage } from './List';
import { PluginCard } from './PluginCard';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Link: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@iconify/react', () => ({
  Icon: () => null,
  InlineIcon: () => null,
}));

vi.mock('@mui/material', async () => {
  const actual = await vi.importActual<typeof import('@mui/material')>('@mui/material');
  return {
    ...actual,
    Box: ({
      sx,
      children,
      component = 'div',
    }: {
      sx?: unknown;
      children?: ReactNode;
      component?: React.ElementType;
    }) => {
      const Element = component;
      return (
        <Element data-sx={typeof sx === 'object' ? JSON.stringify(sx) : String(sx)}>
          {children}
        </Element>
      );
    },
  };
});

afterEach(() => cleanup());

const plugin: PluginPackage = {
  package_id: 'test',
  name: 'test-plugin',
  normalized_name: 'test-plugin',
  logo_image_id: '',
  stars: 0,
  display_name: 'Test Plugin',
  description: 'A plugin used to verify responsive catalog cards.',
  version: '1.0.0',
  deprecated: false,
  has_values_schema: false,
  signed: false,
  production_organizations_count: 0,
  ts: 0,
  official: false,
  repository: {
    url: 'https://example.com',
    kind: 21,
    name: 'test',
    official: false,
    user_alias: '',
    display_name: 'Test',
    repository_id: 'test',
    scanner_disabled: false,
    verified_publisher: false,
  },
};

describe('PluginCard responsive layout', () => {
  it('uses gap-aware widths instead of the former fixed 400px/30% sizing', () => {
    const { container } = render(<PluginCard plugin={plugin} />);

    const root = container.firstElementChild;
    const sx = root?.getAttribute('data-sx');
    expect(sx).toContain('"xs":"100%"');
    expect(sx).toContain('"sm":"calc(50% - 8px)"');
    expect(sx).toContain('"md":"calc(33.333% - 10.667px)"');
    expect(sx).not.toContain('400px');
    expect(sx).not.toContain('30%');
  });
});
