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
import { ApiProxy, K8s } from '@kinvolk/headlamp-plugin/lib';
import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { NameValueTable } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Button, IconButton, Tooltip } from '@mui/material';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import ListSubheader from '@mui/material/ListSubheader';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { pick } from 'lodash';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  type ClusterData,
  getEditableClusterConfig,
  getEffectiveClusterConfig,
  isPrometheusClusterDisabled,
  isPrometheusClusterHidden,
  isPrometheusSettingDisabled,
  isPrometheusSettingHidden,
  isValidSubPath,
  isValidTinkerbellJob,
} from '../../util';
import { DiscoveryIntrospectionDialog } from './DiscoveryIntrospectionDialog';

/**
 * Validates if the given address string is in the correct format.
 * The format should be: namespace/service:port
 *
 * @param {string} address - The address string to validate.
 * @returns {boolean} True if the address is valid, false otherwise.
 */
function isValidAddress(address: string): boolean {
  const regex = /^[a-z0-9-]+\/[a-z0-9-]+:[0-9]+$/;
  return regex.test(address);
}

/**
 * Props for the Settings component.
 * @interface SettingsProps
 * @property {Object.<string, {isMetricsEnabled?: boolean, autoDetect?: boolean, address?: string, defaultTimespan?: string, defaultResolution?: string}>} data - Configuration data for each cluster
 * @property {Function} onDataChange - Callback function when data changes
 */
interface SettingsProps {
  data: Record<
    string,
    {
      isMetricsEnabled?: boolean;
      autoDetect?: boolean;
      address?: string;
      subPath?: string;
      namespaceQueryParam?: boolean;
      defaultTimespan?: string;
      defaultResolution?: string;
      /** Exact Prometheus job label for one Tinkerbell installation. */
      tinkerbellJob?: string;
    }
  >;
  onDataChange: (newData: SettingsProps['data']) => void;
}

/**
 * Settings component for configuring Prometheus metrics.
 */
export function Settings(props: SettingsProps) {
  const { t } = useTranslation();
  const { data, onDataChange } = props;
  const [selectedCluster, setSelectedCluster] = useState('');
  const [addressError, setAddressError] = useState(false);
  const [invalidJob, setInvalidJob] = useState<string>();
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');
  const [introspectionOpen, setIntrospectionOpen] = useState(false);
  const [testNamespace, setTestNamespace] = useState('');
  const testRequestId = useRef(0);
  const request = ApiProxy.request;

  const clusters = K8s.useClustersConf() || {};
  const adminSettings = useSelector((state: any) => state.adminSettings);
  const clusterHidden = isPrometheusClusterHidden(selectedCluster);
  const clusterDisabled = isPrometheusClusterDisabled(selectedCluster);
  const draftClusterData = data?.[selectedCluster] || {};
  const effectiveClusterData = useMemo(
    () => getEffectiveClusterConfig(data, selectedCluster) || {},
    [adminSettings, data, selectedCluster]
  );
  const selectedClusterData =
    clusterHidden || clusterDisabled
      ? { ...effectiveClusterData }
      : { ...effectiveClusterData, ...draftClusterData };
  const settingFields: Array<keyof ClusterData> = [
    'isMetricsEnabled',
    'autoDetect',
    'address',
    'subPath',
    'namespaceQueryParam',
    'defaultTimespan',
    'defaultResolution',
    'tinkerbellJob',
  ];
  const supportedDraft = pick(draftClusterData, settingFields);
  const hasUnsupportedFields =
    Object.keys(supportedDraft).length < Object.keys(draftClusterData).length;
  for (const field of settingFields) {
    if (
      isPrometheusSettingHidden(selectedCluster, field) ||
      isPrometheusSettingDisabled(selectedCluster, field)
    ) {
      if (effectiveClusterData[field] === undefined) {
        if (field === 'isMetricsEnabled' || field === 'autoDetect') {
          Object.assign(selectedClusterData, { [field]: false });
        } else {
          delete selectedClusterData[field];
        }
      } else {
        Object.assign(selectedClusterData, { [field]: effectiveClusterData[field] });
      }
    }
  }

  useEffect(() => {
    if (Object.keys(clusters).length > 0 && !selectedCluster) {
      setSelectedCluster(Object.keys(clusters)[0]);
    }
  }, [clusters, selectedCluster]);

  useEffect(() => {
    if (selectedCluster && !data?.[selectedCluster] && !clusterHidden && !clusterDisabled) {
      const initialConfig = effectiveClusterData;
      onDataChange({
        ...data,
        [selectedCluster]: getEditableClusterConfig(selectedCluster, {
          ...initialConfig,
          isMetricsEnabled: initialConfig.isMetricsEnabled ?? true,
          defaultTimespan: initialConfig.defaultTimespan ?? '24h',
          defaultResolution: initialConfig.defaultResolution ?? 'medium',
        }),
      });
    }
  }, [clusterDisabled, clusterHidden, data, effectiveClusterData, onDataChange, selectedCluster]);
  const isMetricsEnabled = selectedClusterData.isMetricsEnabled ?? true;
  const isAutoDetectEnabled =
    isMetricsEnabled && (selectedClusterData.autoDetect ?? !selectedClusterData.address);
  const isAddressFieldEnabled = isMetricsEnabled && !isAutoDetectEnabled;
  const jobDisabled =
    isPrometheusSettingDisabled(selectedCluster, 'tinkerbellJob') || !isMetricsEnabled;
  const savedJob: unknown = selectedClusterData.tinkerbellJob;
  const job = invalidJob ?? (savedJob === undefined ? 'tinkerbell' : savedJob);
  const jobError =
    typeof job !== 'string'
      ? t('The saved Tinkerbell job must be text.')
      : !isValidTinkerbellJob(job)
      ? t('Use 255 characters or fewer. This value will not be saved.')
      : undefined;

  useEffect(() => {
    setInvalidJob(undefined);
  }, [selectedCluster, selectedClusterData.tinkerbellJob, jobDisabled]);

  function replaceSelectedDraft(draft: ClusterData) {
    onDataChange({
      ...data,
      [selectedCluster]: getEditableClusterConfig(selectedCluster, draft),
    });
  }

  function updateSelectedCluster(patch: ClusterData) {
    replaceSelectedDraft({ ...draftClusterData, ...patch });
  }

  useEffect(() => {
    if (selectedClusterData.address) {
      setAddressError(!isValidAddress(selectedClusterData.address));
    } else {
      setAddressError(false);
    }
    setTestStatus('idle');
    setTestMessage('');
    return () => {
      testRequestId.current += 1;
    };
  }, [
    selectedCluster,
    selectedClusterData.address,
    selectedClusterData.namespaceQueryParam,
    selectedClusterData.subPath,
    isAddressFieldEnabled,
    testNamespace,
  ]);

  const handleTestConnection = async () => {
    if (!selectedClusterData.address || !isValidAddress(selectedClusterData.address)) {
      setAddressError(true);
      setTestMessage(t('Invalid Address Format'));
      setTestStatus('error');
      return;
    }

    if (selectedClusterData.subPath && !isValidSubPath(selectedClusterData.subPath)) {
      setTestMessage(t('Invalid Subpath Format'));
      setTestStatus('error');
      return;
    }

    const requestId = ++testRequestId.current;
    setTestStatus('testing');
    setTestMessage(t('Testing Connection'));

    try {
      const [namespace, serviceAndPort] = selectedClusterData.address.split('/');
      const [service, port] = serviceAndPort.split(':');

      let subPath = selectedClusterData.subPath || '';
      if (subPath && !subPath.startsWith('/')) {
        subPath = '/' + subPath;
      }

      // Standard Prometheus servers return a plain-text body from /-/healthy
      // (e.g. "Prometheus Server is Healthy."), which isn't valid JSON. Some
      // setups also return non-JSON error pages for other statuses. Testing
      // against the query API instead gets us a real JSON response either
      // way, and it verifies the query engine actually works, not just that
      // something is listening on the port.
      const normalizedSubPath = subPath.replace(/\/+$/, '');
      const queryParams = new URLSearchParams({ query: '1' });
      if (selectedClusterData.namespaceQueryParam) {
        queryParams.set('namespace', testNamespace.trim());
      }
      const proxyUrl = `/clusters/${selectedCluster}/api/v1/namespaces/${namespace}/services/${service}:${port}/proxy${normalizedSubPath}/api/v1/query?${queryParams.toString()}`;
      const response = await request(proxyUrl, {
        method: 'GET',
      });

      if (requestId !== testRequestId.current) return;

      if (response?.status !== 'success') {
        const detail =
          typeof (response as any)?.error === 'string' && (response as any).error.trim()
            ? (response as any).error.trim()
            : response?.status ?? 'unknown';
        throw new Error(t('Unexpected response from Prometheus: {{ detail }}', { detail }));
      }

      setTestStatus('success');
      setTestMessage(t('Connection successful!'));
    } catch (err) {
      if (requestId !== testRequestId.current) return;
      setTestStatus('error');
      const errorMessage = err instanceof Error ? err.message : String(err);
      setTestMessage(t('Connection failed: {{ errorMessage }}', { errorMessage }));
      console.error(err);
    }
  };

  const settingsRows = [
    !isPrometheusSettingHidden(selectedCluster, 'isMetricsEnabled') && {
      name: t('Enable Metrics'),
      value: (
        <Switch
          inputProps={{ 'aria-label': t('Enable Metrics') }}
          checked={isMetricsEnabled}
          disabled={isPrometheusSettingDisabled(selectedCluster, 'isMetricsEnabled')}
          onChange={e => updateSelectedCluster({ isMetricsEnabled: e.target.checked })}
        />
      ),
    },
    !isPrometheusSettingHidden(selectedCluster, 'autoDetect') && {
      name: t('Auto detect'),
      value: (
        <Box display="flex" alignItems="center" gap={1}>
          <Switch
            inputProps={{ 'aria-label': t('Auto detect') }}
            disabled={
              isPrometheusSettingDisabled(selectedCluster, 'autoDetect') || !isMetricsEnabled
            }
            checked={isAutoDetectEnabled}
            onChange={e => updateSelectedCluster({ autoDetect: e.target.checked })}
          />
          <Tooltip title={t('Prometheus autodetection info')}>
            <span>
              <IconButton
                size="small"
                disabled={!isAutoDetectEnabled}
                onClick={() => setIntrospectionOpen(true)}
                aria-label={t('Prometheus autodetection info')}
              >
                <Icon icon="mdi:information-outline" width="20px" height="20px" />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      ),
    },
    !isPrometheusSettingHidden(selectedCluster, 'namespaceQueryParam') && {
      name: t('Send resource namespace'),
      value: (
        <Box>
          <Switch
            inputProps={{ 'aria-label': t('Send resource namespace') }}
            disabled={
              isPrometheusSettingDisabled(selectedCluster, 'namespaceQueryParam') ||
              !isMetricsEnabled
            }
            checked={selectedClusterData.namespaceQueryParam ?? false}
            onChange={event => updateSelectedCluster({ namespaceQueryParam: event.target.checked })}
          />
          <Typography variant="body2">
            {t(
              'Send the resource namespace as a query parameter for prom-label-proxy. Configure its service address manually.'
            )}
          </Typography>
        </Box>
      ),
    },
    !isPrometheusSettingHidden(selectedCluster, 'address') && {
      name: t('Prometheus Service Address'),
      value: (
        <Box display="flex" flexDirection="column" width="100%">
          <Box display="flex" gap={2} alignItems="flex-start">
            <TextField
              inputProps={{ 'aria-label': t('Prometheus Service Address') }}
              disabled={
                isPrometheusSettingDisabled(selectedCluster, 'address') || !isAddressFieldEnabled
              }
              helperText={
                addressError
                  ? t('Invalid format. Use: namespace/service-name:port')
                  : t(
                      'Address of the Prometheus Service, only used when auto-detection is disabled. Format: namespace/service-name:port'
                    )
              }
              error={addressError}
              value={selectedClusterData.address || ''}
              onChange={e => {
                const newAddress = e.target.value;
                updateSelectedCluster({
                  address: newAddress,
                  autoDetect: !newAddress,
                });
                setAddressError(!isValidAddress(newAddress));
              }}
            />
            <Button
              variant="contained"
              disabled={
                isPrometheusSettingDisabled(selectedCluster, 'address') ||
                !isAddressFieldEnabled ||
                addressError ||
                !selectedClusterData.address ||
                testStatus === 'testing' ||
                (selectedClusterData.namespaceQueryParam && !testNamespace.trim())
              }
              onClick={handleTestConnection}
              sx={{ mt: 1, minWidth: '100px' }}
            >
              {t('Test Connection')}
            </Button>
          </Box>
          {selectedClusterData.namespaceQueryParam && (
            <TextField
              label={t('Namespace for connection test')}
              value={testNamespace}
              disabled={!isAddressFieldEnabled}
              onChange={event => setTestNamespace(event.target.value)}
              helperText={t('Charts use the namespace of the resource being viewed.')}
              sx={{ mt: 2 }}
            />
          )}
          {testStatus !== 'idle' && testMessage && (
            <Alert
              severity={testStatus === 'success' ? 'success' : 'error'}
              sx={{ mt: 2, width: 'fit-content' }}
            >
              {testMessage}
            </Alert>
          )}
        </Box>
      ),
    },
    !isPrometheusSettingHidden(selectedCluster, 'subPath') && {
      name: t('Prometheus Service Subpath'),
      value: (
        <TextField
          inputProps={{ 'aria-label': t('Prometheus Service Subpath') }}
          value={selectedClusterData.subPath || ''}
          disabled={
            isPrometheusSettingDisabled(selectedCluster, 'subPath') || !isAddressFieldEnabled
          }
          helperText={t(
            "Optional subpath to the Prometheus Service endpoint. Only used when auto-detection is disabled. Examples: 'prometheus'."
          )}
          onChange={e => {
            const newSubPath = e.target.value;
            updateSelectedCluster({ subPath: newSubPath });
          }}
        />
      ),
    },
    !isPrometheusSettingHidden(selectedCluster, 'tinkerbellJob') && {
      name: t('Tinkerbell Scrape Job'),
      value: (
        <TextField
          inputProps={{ 'aria-label': t('Tinkerbell Scrape Job') }}
          disabled={jobDisabled}
          value={typeof job === 'string' ? job : ''}
          error={!!jobError}
          helperText={jobError}
          onChange={e => {
            const value = e.target.value;
            if (!isValidTinkerbellJob(value)) {
              setInvalidJob(value);
              return;
            }
            setInvalidJob(undefined);
            updateSelectedCluster({ tinkerbellJob: value });
          }}
        />
      ),
    },
    !isPrometheusSettingHidden(selectedCluster, 'defaultTimespan') && {
      name: t('Default Timespan'),
      value: (
        <Select
          inputProps={{ 'aria-label': t('Default Timespan') }}
          disabled={
            isPrometheusSettingDisabled(selectedCluster, 'defaultTimespan') || !isMetricsEnabled
          }
          value={selectedClusterData.defaultTimespan || '24h'}
          onChange={e => updateSelectedCluster({ defaultTimespan: e.target.value })}
        >
          <MenuItem value={'10m'}>{t('10 minutes')}</MenuItem>
          <MenuItem value={'30m'}>{t('30 minutes')}</MenuItem>
          <MenuItem value={'1h'}>{t('1 hour')}</MenuItem>
          <MenuItem value={'3h'}>{t('3 hours')}</MenuItem>
          <MenuItem value={'6h'}>{t('6 hours')}</MenuItem>
          <MenuItem value={'12h'}>{t('12 hours')}</MenuItem>
          <MenuItem value={'24h'}>{t('24 hours')}</MenuItem>
          <MenuItem value={'48h'}>{t('48 hours')}</MenuItem>
          <MenuItem value={'today'}>{t('Today')}</MenuItem>
          <MenuItem value={'yesterday'}>{t('Yesterday')}</MenuItem>
          <MenuItem value={'week'}>{t('Week')}</MenuItem>
          <MenuItem value={'lastweek'}>{t('Last week')}</MenuItem>
          <MenuItem value={'7d'}>{t('7 days')}</MenuItem>
          <MenuItem value={'14d'}>{t('14 days')}</MenuItem>
        </Select>
      ),
    },
    !isPrometheusSettingHidden(selectedCluster, 'defaultResolution') && {
      name: t('Default Resolution'),
      value: (
        <Select
          inputProps={{ 'aria-label': t('Default Resolution') }}
          disabled={
            isPrometheusSettingDisabled(selectedCluster, 'defaultResolution') || !isMetricsEnabled
          }
          value={selectedClusterData.defaultResolution || 'medium'}
          onChange={e => updateSelectedCluster({ defaultResolution: e.target.value })}
        >
          <ListSubheader>{t('Automatic resolution')}</ListSubheader>
          <MenuItem value="low">{t('Low res.')}</MenuItem>
          <MenuItem value="medium">{t('Medium res.')}</MenuItem>
          <MenuItem value="high">{t('High res.')}</MenuItem>

          <ListSubheader>{t('Fixed resolution')}</ListSubheader>
          <MenuItem value="10s">10s</MenuItem>
          <MenuItem value="30s">30s</MenuItem>
          <MenuItem value="1m">1m</MenuItem>
          <MenuItem value="5m">5m</MenuItem>
          <MenuItem value="15m">15m</MenuItem>
          <MenuItem value="1h">1h</MenuItem>
        </Select>
      ),
    },
  ].filter(Boolean) as Array<{ name: string; value: ReactNode }>;

  return (
    <Box width={'80%'}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
        <Typography variant="h6">{t('Select Cluster')}</Typography>
        <Select
          inputProps={{ 'aria-label': t('Select Cluster') }}
          value={selectedCluster}
          onChange={e => setSelectedCluster(e.target.value)}
        >
          {Object.keys(clusters).map(clusterName => (
            <MenuItem key={clusterName} value={clusterName}>
              {clusterName}
            </MenuItem>
          ))}
        </Select>
      </Box>
      {!clusterHidden && !clusterDisabled && hasUnsupportedFields && (
        <Alert
          severity="warning"
          sx={{ mb: 2 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => replaceSelectedDraft(supportedDraft)}
            >
              {t('Remove unsupported fields')}
            </Button>
          }
        >
          {t(
            'This cluster has unsupported settings. Remove them, then save to keep the remaining settings.'
          )}
        </Alert>
      )}
      {!clusterHidden && <NameValueTable rows={settingsRows} />}
      <DiscoveryIntrospectionDialog
        open={introspectionOpen}
        onClose={() => setIntrospectionOpen(false)}
        cluster={selectedCluster}
      />
    </Box>
  );
}
