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
import { PluginManager, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { ConfirmDialog, SectionHeader } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Loader } from '@kinvolk/headlamp-plugin/lib/components/common';
import {
  Alert,
  Badge,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  IconButton,
  List,
  ListItem,
  Pagination,
  Popover,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import React, { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import semver from 'semver';
import { isAksOptimizedPlugin, useCatalogMode } from '../../aks';
import {
  configStore,
  isPluginCatalogSettingDisabled,
  isPluginCatalogSettingHidden,
  PluginCatalogConfig,
  usePluginCatalogConfig,
} from '../../config';
import { getExternalProxyEndpoint } from './externalProxy';
import { fetchAllPages } from './pagination';
import { PluginCard } from './PluginCard';

const PAGE_SIZE = 60; // Maximum allowed by the API
const ARTIFACTHUB_HEADLAMP_PLUGIN_KIND = '21';
const ORGANIZATION_NAME = 'headlamp';

type PluginSearchResult = {
  packages: PluginPackage[];
  total?: number;
};

export interface PluginPackage {
  package_id: string;
  name: string;
  normalized_name: string;
  logo_image_id: string;
  stars: number;
  display_name: string;
  description: string;
  version: string;
  deprecated: boolean;
  has_values_schema: boolean;
  signed: boolean;
  production_organizations_count: number;
  ts: number;
  official: boolean;
  repository: {
    url: string;
    kind: number;
    name: string;
    official: boolean;
    user_alias: string;
    display_name: string;
    repository_id: string;
    scanner_disabled: boolean;
    verified_publisher: boolean;
    organization_name?: string;
  };
  isInstalled?: boolean;
  isUpdateAvailable?: boolean;
}

async function fetchPlugins(
  offset: number,
  config: PluginCatalogConfig,
  aksMode: boolean,
  org?: string
): Promise<PluginSearchResult> {
  const url = 'https://artifacthub.io/api/v1/packages/search';

  const params: Record<string, string> = {
    kind: ARTIFACTHUB_HEADLAMP_PLUGIN_KIND,
    limit: PAGE_SIZE.toString(),
    offset: offset.toString(),
  };

  if (org) {
    params.org = org;
  } else if (!aksMode) {
    const onlyOfficialPlugins = config?.displayOnlyOfficialPlugins ?? true;
    const onlyVerifiedPlugins = config?.displayOnlyVerifiedPlugins ?? true;

    params.official = onlyOfficialPlugins.toString();
    params.verified_publisher = onlyVerifiedPlugins.toString();
  }

  const queryString = new URLSearchParams(params).toString();
  const finalUrl = `${url}?${queryString}`;

  const response = await fetch(getExternalProxyEndpoint(), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Forward-To': finalUrl,
    },
  });

  if (response.ok) {
    const data = await response.json();
    const total = data?.metadata?.total;

    return {
      packages: data.packages,
      total: Number.isFinite(total) && total > 0 ? total : undefined,
    };
  } else {
    throw new Error('Request failed');
  }
}

async function fetchAllPlugins(config: PluginCatalogConfig, aksMode: boolean) {
  return fetchAllPages(offset => fetchPlugins(offset, config, aksMode), PAGE_SIZE);
}

async function fetchOrgPlugins(org: string, config: PluginCatalogConfig, aksMode: boolean) {
  if (aksMode) {
    return fetchAllPages(offset => fetchPlugins(offset, config, aksMode, org), PAGE_SIZE);
  }
  const { packages } = await fetchPlugins(0, config, aksMode, org);
  return packages;
}

async function processPlugins(config: PluginCatalogConfig, aksMode: boolean) {
  const [allPlugins, orgPlugins] = await Promise.all([
    aksMode && config.displayOnlyAksOptimizedPlugins === false
      ? Promise.resolve([])
      : fetchAllPlugins(config, aksMode),
    fetchOrgPlugins(ORGANIZATION_NAME, config, aksMode),
  ]);

  let pluginData: Record<string, any>[] = [];
  try {
    // @todo: Note: PluginManager.list is badly typed at time of writing
    pluginData = (await PluginManager.list()) as Record<string, any>[];
  } catch (err) {
    console.log('plugin-catalog: Failed to list plugins', err);
  }
  const installedVersions: Record<string, string> = pluginData.reduce((acc, plugin) => {
    if (plugin.folderName && plugin.artifacthubVersion) {
      acc[plugin.folderName] = plugin.artifacthubVersion;
    }
    return acc;
  }, {});

  // Merge all plugins and org-specific plugins, removing duplicates
  const mergedPlugins = [...allPlugins, ...orgPlugins];
  const uniquePlugins = Array.from(
    new Map(mergedPlugins.map(plugin => [plugin.package_id, plugin])).values()
  );

  const pluginsWithInstallStatus = uniquePlugins
    .map((pkg: PluginPackage) => {
      const installedVersion = installedVersions[pkg.name];
      let isInstalled = false;
      let isUpdateAvailable = false;

      if (installedVersion) {
        isInstalled = true;
        if (semver.valid(pkg.version) && semver.valid(installedVersion)) {
          isUpdateAvailable = semver.gt(pkg.version, installedVersion);
        }
      }

      return {
        ...pkg,
        isInstalled,
        isUpdateAvailable,
      };
    })
    // Reorder so plugins with logos show first.
    .sort((a, b) => (!!b.logo_image_id ? 1 : 0) - (!!a.logo_image_id ? 1 : 0));

  if (!aksMode) {
    return { plugins: pluginsWithInstallStatus };
  }
  return {
    plugins: pluginsWithInstallStatus.filter(plugin =>
      config.displayOnlyAksOptimizedPlugins !== false
        ? isAksOptimizedPlugin(plugin)
        : plugin.repository?.organization_name === ORGANIZATION_NAME
    ),
  };
}

export interface PurePluginListProps {
  aksMode?: boolean;
  plugins: PluginPackage[] | null;
  totalPages: number;
  page: number;
  search: string;
  onSearchChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onPageChange: (event: React.ChangeEvent<unknown>, page: number) => void;
  isOfficialSwitchChecked: boolean;
  isOfficialSwitchHidden?: boolean;
  isOfficialSwitchDisabled?: boolean;
  onOfficialSwitchChange: (isChecked: boolean) => void;
  isVerifiedSwitchChecked: boolean;
  isVerifiedSwitchHidden?: boolean;
  isVerifiedSwitchDisabled?: boolean;
  onVerifiedSwitchChange: (isChecked: boolean) => void;
  /** Shown above the plugins when they couldn't be loaded. */
  error?: string | null;
  onRetry?: () => void;
}

interface CatalogFilterSwitchProps {
  aksMode?: boolean;
  isChecked: boolean;
  disabled?: boolean;
  onChange: (isChecked: boolean) => void;
}

function CatalogFilterSwitch({
  onChange,
  isChecked,
  disabled = false,
  aksMode = false,
}: CatalogFilterSwitchProps) {
  const { t } = useTranslation();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const label = aksMode ? t('AKS optimized') : t('Only Official');
  return (
    <>
      <FormControlLabel
        control={
          <Switch
            checked={isChecked}
            disabled={disabled}
            size="small"
            inputProps={{ 'aria-label': label }}
            onChange={() => {
              if (isChecked) {
                setIsConfirmOpen(true);
              } else {
                onChange(true);
              }
            }}
          />
        }
        sx={{ gap: 1 }}
        label={<Typography>{label}</Typography>}
      />
      <ConfirmDialog
        // @ts-ignore
        open={isConfirmOpen}
        title={
          aksMode
            ? t('Do you want to show plugins that are not AKS optimized?')
            : t('Do you want to show non-official plugins?')
        }
        description={
          aksMode
            ? t(
                'Important: Plugins that are not AKS optimized are published by third parties and have not been validated for use with AKS Desktop. Are you sure you want to show them?'
              )
            : t(
                "Important: Non-official plugins may not be published by the actual projects they are related to, nor by Headlamp's maintainers. Are you sure you want to show them?"
              )
        }
        handleClose={() => setIsConfirmOpen(false)}
        onConfirm={() => {
          onChange(false);
        }}
      />
    </>
  );
}

interface CatalogFiltersProps {
  isOfficialChecked: boolean;
  isOfficialHidden?: boolean;
  isOfficialDisabled?: boolean;
  onOfficialChange: (isChecked: boolean) => void;
  isVerifiedChecked: boolean;
  isVerifiedHidden?: boolean;
  isVerifiedDisabled?: boolean;
  onVerifiedChange: (isChecked: boolean) => void;
}

interface CatalogFilterOption {
  key: 'official' | 'verified';
  label: string;
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
  disabled: boolean;
  confirmationTitle: string;
  confirmationDescription: string;
}

function CatalogFilters({
  isOfficialChecked,
  isOfficialHidden = false,
  isOfficialDisabled = false,
  onOfficialChange,
  isVerifiedChecked,
  isVerifiedHidden = false,
  isVerifiedDisabled = false,
  onVerifiedChange,
}: CatalogFiltersProps) {
  const { t } = useTranslation();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [pendingFilter, setPendingFilter] = useState<CatalogFilterOption | null>(null);
  const filters = (
    [
      {
        key: 'official',
        label: t('Only official plugins'),
        isChecked: isOfficialChecked,
        onChange: onOfficialChange,
        disabled: isOfficialDisabled,
        confirmationTitle: t('Do you want to show non-official plugins?'),
        confirmationDescription: t(
          "Important: Non-official plugins may not be published by the actual projects they are related to, nor by Headlamp's maintainers. Are you sure you want to show them?"
        ),
      },
      {
        key: 'verified',
        label: t('Only verified publishers'),
        isChecked: isVerifiedChecked,
        onChange: onVerifiedChange,
        disabled: isVerifiedDisabled,
        confirmationTitle: t('Do you want to show plugins from unverified publishers?'),
        confirmationDescription: t(
          'Important: Plugins from unverified publishers have not had their publisher identity confirmed on Artifact Hub. Are you sure you want to show them?'
        ),
      },
    ] as CatalogFilterOption[]
  ).filter(filter => !(filter.key === 'official' ? isOfficialHidden : isVerifiedHidden));
  if (filters.length === 0) return null;
  const activeFilterCount = filters.filter(filter => filter.isChecked).length;
  const filterLabel = `${t('Filters')} (${activeFilterCount})`;
  const activeFilterLabel =
    filters
      .filter(filter => filter.isChecked)
      .map(filter => filter.label)
      .join(', ') || t('Filters');

  return (
    <>
      <Tooltip title={`${activeFilterLabel} (${activeFilterCount})`}>
        <Badge badgeContent={activeFilterCount} color="primary">
          <IconButton
            aria-label={`${activeFilterLabel}, ${filterLabel}`}
            color={activeFilterCount > 0 ? 'primary' : 'default'}
            aria-haspopup="dialog"
            aria-expanded={Boolean(anchorEl)}
            aria-controls={anchorEl ? 'plugin-catalog-filters' : undefined}
            onClick={event => setAnchorEl(event.currentTarget)}
          >
            <Icon icon="mdi:filter-variant" width={24} height={24} />
          </IconButton>
        </Badge>
      </Tooltip>
      <Popover
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        PaperProps={{
          id: 'plugin-catalog-filters',
          role: 'dialog',
          'aria-label': t('Filters'),
        }}
      >
        <List aria-label={t('Filters')} dense disablePadding>
          {filters.map(filter => (
            <ListItem key={filter.key}>
              <FormControlLabel
                label={filter.label}
                control={
                  <Checkbox
                    checked={filter.isChecked}
                    disabled={filter.disabled}
                    size="small"
                    disableRipple
                    onChange={() => {
                      if (filter.isChecked) {
                        setAnchorEl(null);
                        setPendingFilter(filter);
                      } else {
                        filter.onChange(true);
                      }
                    }}
                  />
                }
              />
            </ListItem>
          ))}
        </List>
      </Popover>
      <ConfirmDialog
        // @ts-ignore
        open={!!pendingFilter}
        title={pendingFilter?.confirmationTitle}
        description={pendingFilter?.confirmationDescription}
        handleClose={() => setPendingFilter(null)}
        onConfirm={() => {
          pendingFilter?.onChange(false);
          setPendingFilter(null);
        }}
      />
    </>
  );
}

export function PurePluginList({
  aksMode = false,
  plugins,
  totalPages,
  page,
  search,
  onSearchChange,
  onPageChange,
  isOfficialSwitchChecked,
  isOfficialSwitchHidden = false,
  isOfficialSwitchDisabled = false,
  onOfficialSwitchChange,
  isVerifiedSwitchChecked,
  isVerifiedSwitchHidden = false,
  isVerifiedSwitchDisabled = false,
  onVerifiedSwitchChange,
  error,
  onRetry,
}: PurePluginListProps) {
  const { t } = useTranslation();
  return (
    <>
      <SectionHeader
        title={t('Plugins')}
        titleSideActions={
          aksMode && !isOfficialSwitchHidden
            ? [
                <Box key="aks-filter" pl={2}>
                  <CatalogFilterSwitch
                    aksMode
                    isChecked={isOfficialSwitchChecked}
                    disabled={isOfficialSwitchDisabled}
                    onChange={onOfficialSwitchChange}
                  />
                </Box>,
              ]
            : []
        }
        actions={[
          <Box
            key="catalog-actions"
            display="flex"
            alignItems="center"
            flexWrap="wrap"
            gap={2}
            sx={{ margin: { xs: 0, sm: '0 1rem' } }}
          >
            <TextField
              size="small"
              sx={{ width: { xs: '100%', sm: '200px', md: '250px' } }}
              id="outlined-basic"
              label={t('Search')}
              value={search}
              onChange={onSearchChange}
            />
            {!aksMode && (
              <CatalogFilters
                isOfficialChecked={isOfficialSwitchChecked}
                isOfficialHidden={isOfficialSwitchHidden}
                isOfficialDisabled={isOfficialSwitchDisabled}
                onOfficialChange={onOfficialSwitchChange}
                isVerifiedChecked={isVerifiedSwitchChecked}
                isVerifiedHidden={isVerifiedSwitchHidden}
                isVerifiedDisabled={isVerifiedSwitchDisabled}
                onVerifiedChange={onVerifiedSwitchChange}
              />
            )}
            <Tooltip title={t('Plugin Settings')}>
              <IconButton
                component={RouterLink}
                to="/settings/plugins"
                aria-label={t('Plugin Settings')}
              >
                <Icon icon="mdi:cog" />
              </IconButton>
            </Tooltip>
          </Box>,
        ]}
      />
      {error && <Alert severity="error">{error}</Alert>}
      {/* Shown with the error, also when earlier results for the same filters are still on
          screen, for example after switching a filter away and back. */}
      {error && onRetry && (
        <Box mt={2} mx="auto" maxWidth="max-content">
          <Button variant="contained" onClick={onRetry}>
            {t('Try again')}
          </Button>
        </Box>
      )}
      <Box
        display="flex"
        flexWrap="wrap"
        justifyContent="flex-start"
        alignContent="stretch"
        sx={{ gap: 2 }}
      >
        {plugins ? (
          plugins.length > 0 ? (
            plugins.map(plugin => <PluginCard key={plugin.package_id} plugin={plugin} />)
          ) : (
            <Box textAlign="center" paddingTop={2} sx={{ width: '100%' }}>
              <Typography align="center">{t('No plugins found')}</Typography>
            </Box>
          )
        ) : error ? null : (
          <Box mt={2} mx="auto" maxWidth="max-content">
            <Loader title={t('Loading')} />
          </Box>
        )}
      </Box>
      {totalPages > 1 && (
        <Box mt={2} mx="auto" maxWidth="max-content">
          <Pagination
            size="large"
            shape="rounded"
            page={page}
            count={totalPages}
            color="primary"
            onChange={onPageChange}
          />
        </Box>
      )}
    </>
  );
}

export function PluginList() {
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<{ key: string; plugins: PluginPackage[] } | null>(null);
  const [error, setError] = useState<{ key: string } | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [page, setPage] = useState(1);
  const conf = usePluginCatalogConfig();
  const mode = useCatalogMode();
  const aksMode = mode === 'aks';
  const onlyOfficial = conf?.displayOnlyOfficialPlugins ?? true;
  const onlyVerified = conf?.displayOnlyVerifiedPlugins ?? true;
  const onlyAksOptimized = conf?.displayOnlyAksOptimizedPlugins ?? true;
  const officialSetting: keyof PluginCatalogConfig = aksMode
    ? 'displayOnlyAksOptimizedPlugins'
    : 'displayOnlyOfficialPlugins';
  const officialHidden = isPluginCatalogSettingHidden(officialSetting);
  const officialDisabled = isPluginCatalogSettingDisabled(officialSetting);
  const verifiedHidden = isPluginCatalogSettingHidden('displayOnlyVerifiedPlugins');
  const verifiedDisabled = isPluginCatalogSettingDisabled('displayOnlyVerifiedPlugins');
  const key = aksMode ? `aks:${onlyAksOptimized}` : `${mode}:${onlyOfficial}:${onlyVerified}`;
  const { t } = useTranslation();

  useEffect(() => {
    if (mode === 'loading') return;
    let active = true;
    setPage(1);
    const fetchAndProcessPlugins = async () => {
      try {
        const { plugins } = await processPlugins(
          {
            displayOnlyOfficialPlugins: onlyOfficial,
            displayOnlyVerifiedPlugins: onlyVerified,
            displayOnlyAksOptimizedPlugins: onlyAksOptimized,
          },
          aksMode
        );
        if (active) {
          setResult({ key, plugins });
          setError(null);
        }
      } catch (error) {
        console.error('plugin-catalog: Failed to fetch plugins', error);
        if (active) setError({ key });
      }
    };
    fetchAndProcessPlugins();
    return () => {
      active = false;
    };
  }, [mode, aksMode, onlyOfficial, onlyVerified, onlyAksOptimized, key, retryCount]);

  const allPlugins = result?.key === key ? result.plugins : null;

  const filteredPlugins = useMemo(() => {
    if (!allPlugins) return null;
    return allPlugins.filter(
      plugin =>
        plugin.name.toLowerCase().includes(search.toLowerCase()) ||
        plugin.description.toLowerCase().includes(search.toLowerCase())
    );
  }, [allPlugins, search]);

  const paginatedPlugins = useMemo(() => {
    if (!filteredPlugins) return null;
    const startIndex = (page - 1) * PAGE_SIZE;
    return filteredPlugins.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredPlugins, page]);

  const totalPages = useMemo(() => {
    if (!filteredPlugins) return 0;
    return Math.ceil(filteredPlugins.length / PAGE_SIZE);
  }, [filteredPlugins]);

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(event.target.value);
    setPage(1);
  };

  const handlePageChange = (event: React.ChangeEvent<unknown>, newPage: number) => {
    setPage(newPage);
  };

  return (
    <PurePluginList
      aksMode={aksMode}
      plugins={paginatedPlugins}
      totalPages={totalPages}
      page={page}
      search={search}
      onSearchChange={handleSearchChange}
      onPageChange={handlePageChange}
      isOfficialSwitchChecked={aksMode ? onlyAksOptimized : onlyOfficial}
      isOfficialSwitchHidden={officialHidden}
      isOfficialSwitchDisabled={officialDisabled}
      onOfficialSwitchChange={(isChecked: boolean) => {
        if (officialHidden || officialDisabled) return;
        configStore.update(
          aksMode
            ? { displayOnlyAksOptimizedPlugins: isChecked }
            : { displayOnlyOfficialPlugins: isChecked }
        );
      }}
      isVerifiedSwitchChecked={onlyVerified}
      isVerifiedSwitchHidden={verifiedHidden}
      isVerifiedSwitchDisabled={verifiedDisabled}
      onVerifiedSwitchChange={(isChecked: boolean) => {
        if (verifiedHidden || verifiedDisabled) return;
        configStore.update({ displayOnlyVerifiedPlugins: isChecked });
      }}
      error={error?.key === key ? t('Failed to fetch plugins') : null}
      onRetry={() => {
        setError(null);
        setRetryCount(count => count + 1);
      }}
    />
  );
}
