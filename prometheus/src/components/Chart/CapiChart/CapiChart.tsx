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
import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { Loader, SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ListSubheader from '@mui/material/ListSubheader';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import { useTheme } from '@mui/material/styles';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { useEffect, useState } from 'react';
import { useMetricsCluster } from '../../../metricsCluster';
import {
  getConfigStore,
  getPrometheusInterval,
  getPrometheusPrefix,
  getPrometheusResolution,
  getPrometheusSubPath,
} from '../../../util';
import { createTickTimestampFormatter } from '../../../util';
import { PrometheusNotFoundBanner } from '../common';
import { CustomToggleButton } from '../GenericMetricsChart/GenericMetricsChart';

interface ChartConfig {
  key: string;
  label: string;
  icon: string;
  queries: Record<string, string>;
  component: React.ComponentType<any>;
}

/**
 * Props for the CapiChart component.
 * @interface CapiChartProps
 * @property {ChartConfig[]} chartConfigs - List of available chart configurations for this resource.
 * @property {string} [defaultChart] - Optional key of the chart to select by default.
 */
interface CapiChartProps {
  chartConfigs: ChartConfig[];
  defaultChart?: string;
}

/**
 * A generic chart container for Cluster API metrics.
 * Handles Prometheus state checking, interval/resolution selection, and
 * switching between different chart variants (e.g., Reconcile Rate vs Duration).
 */
export function CapiChart(props: CapiChartProps) {
  const { t } = useTranslation();

  enum prometheusState {
    UNKNOWN,
    LOADING,
    ERROR,
    INSTALLED,
  }

  const cluster = useMetricsCluster();
  const configStore = getConfigStore();
  const useClusterConfig = configStore.useConfig();
  const clusterConfig = useClusterConfig();
  const theme = useTheme();

  const [refresh, setRefresh] = useState<boolean>(true);
  const [prometheusPrefix, setPrometheusPrefix] = useState<string | null>(null);
  const [state, setState] = useState<prometheusState>(prometheusState.LOADING);
  const [isVisible, setIsVisible] = useState<boolean>(false);
  useEffect(() => {
    const isEnabled = clusterConfig?.[cluster]?.isMetricsEnabled || false;
    setIsVisible(isEnabled);

    if (!isEnabled) {
      setState(prometheusState.UNKNOWN);
      setPrometheusPrefix(null);
      return;
    }

    setState(prometheusState.LOADING);
    (async () => {
      try {
        const prefix = await getPrometheusPrefix(cluster);
        if (prefix) {
          setPrometheusPrefix(prefix);
          setState(prometheusState.INSTALLED);
        } else {
          setState(prometheusState.UNKNOWN);
        }
      } catch (e) {
        console.error('Error checking Prometheus installation:', e);
        setState(prometheusState.ERROR);
      }
    })();
  }, [clusterConfig, cluster]);

  const interval = getPrometheusInterval(cluster);
  const graphResolution = getPrometheusResolution(cluster);
  const subPath = getPrometheusSubPath(cluster);

  const [timespan, setTimespan] = useState(interval ?? '1h');
  const [resolution, setResolution] = useState(graphResolution ?? 'medium');
  const [selectedChart, setSelectedChart] = useState<string>(
    props.defaultChart || props.chartConfigs[0]?.key || ''
  );

  if (!isVisible || props.chartConfigs.length === 0) {
    return null;
  }

  const handleChartVariantChange = (event: React.MouseEvent<HTMLButtonElement>) => {
    setSelectedChart(event.currentTarget.value);
  };

  const CapiTooltip = props => {
    const { active, payload, label } = props;
    if (active && payload && payload.length) {
      const formatter = createTickTimestampFormatter(timespan);
      return (
        <div
          style={{
            backgroundColor: theme.palette.background.paper,
            border: `1px solid ${theme.palette.divider}`,
            padding: theme.spacing(1),
            borderRadius: theme.shape.borderRadius,
          }}
        >
          <p>{t('Time: {{ time }}', { time: formatter(label) })}</p>
          {payload.map((p, i) => (
            <p key={i} style={{ color: p.color }}>
              {`${p.name}: ${p.value}`}
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  const translateChartLabel = (config: ChartConfig) => {
    switch (config.key) {
      case 'cache':
        return t('Cluster Cache');
      case 'reconcile':
        return t('Reconcile Rate');
      case 'duration':
        return t('Reconcile Duration');
      case 'workers':
        return t('Workers');
      case 'queue':
        return t('Work Queue');
      case 'ssa-cache':
        return t('SSA Cache');
      case 'webhook':
        return t('Webhook Performance');
      default:
        return config.label;
    }
  };

  const currentChartConfig = props.chartConfigs.find(config => config.key === selectedChart);
  return (
    <SectionBox>
      <Paper variant="outlined" sx={{ p: 1 }}>
        {state === prometheusState.INSTALLED && (
          <>
            <Box display="flex" gap={1} justifyContent="space-between" mb={2}>
              <Box display="flex" gap={1}>
                <ToggleButtonGroup
                  onChange={handleChartVariantChange}
                  size="small"
                  aria-label={t('metric chooser')}
                  value={selectedChart}
                  exclusive
                >
                  {props.chartConfigs.map(config => (
                    <CustomToggleButton
                      key={config.key}
                      label={translateChartLabel(config)}
                      value={config.key}
                      icon={config.icon}
                    />
                  ))}
                </ToggleButtonGroup>
              </Box>
              <Box display="flex" gap={1}>
                <Button
                  variant="outlined"
                  size="small"
                  onClick={() => {
                    setRefresh(refresh => !refresh);
                  }}
                  startIcon={<Icon icon={refresh ? 'mdi:pause' : 'mdi:play'} />}
                  sx={{ filter: 'grayscale(1.0)' }}
                >
                  {refresh ? t('Pause') : t('Resume')}
                </Button>
                <Box>
                  <Select
                    inputProps={{ 'aria-label': t('Timespan') }}
                    variant="outlined"
                    size="small"
                    name="Time"
                    value={timespan}
                    onChange={e => setTimespan(e.target.value)}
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
                </Box>
                <Box>
                  <Select
                    inputProps={{ 'aria-label': t('Resolution') }}
                    variant="outlined"
                    size="small"
                    name="Time"
                    value={resolution}
                    onChange={e => setResolution(e.target.value)}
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
                </Box>
              </Box>
            </Box>
            <Box
              sx={{
                height: '400px',
                border: `1px solid ${theme.palette.divider}`,
                borderRadius: 1,
                p: 2,
              }}
            >
              {currentChartConfig && (
                <currentChartConfig.component
                  refresh={refresh}
                  prometheusPrefix={prometheusPrefix}
                  resolution={resolution}
                  subPath={subPath}
                  timespan={timespan}
                  CapiTooltip={CapiTooltip}
                  {...currentChartConfig.queries}
                />
              )}
            </Box>
          </>
        )}

        {state === prometheusState.LOADING ? (
          <Box m={2}>
            <Loader title={t('Loading Prometheus Info')} />
          </Box>
        ) : state === prometheusState.ERROR ? (
          <Box m={2}>
            <Alert severity="warning">{t('Error fetching Prometheus Info')}</Alert>
          </Box>
        ) : state === prometheusState.UNKNOWN ? (
          <PrometheusNotFoundBanner />
        ) : null}
      </Paper>
    </SectionBox>
  );
}

/**
 * Generates X-axis props for recharts with proper timestamp formatting.
 * @param timespan - The current chart timespan.
 * @param theme - The MUI theme for styling.
 * @returns Object containing dataKey, tickLine, and tick renderer.
 */
export function getChartXAxisProps(timespan: string, theme: any) {
  const xTickFormatter = createTickTimestampFormatter(timespan);
  return {
    dataKey: 'timestamp',
    tickLine: false,
    tick: (tickProps: any) => {
      const value = xTickFormatter(tickProps.payload.value);
      if (!value) return null;
      return (
        <g
          transform={`translate(${tickProps.x},${tickProps.y})`}
          fill={theme.palette.text.secondary}
        >
          <text x={0} y={10} dy={0} textAnchor="middle" style={{ fontSize: '11px' }}>
            {value}
          </text>
        </g>
      );
    },
  };
}
