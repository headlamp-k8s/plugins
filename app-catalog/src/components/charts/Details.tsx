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

import { Router, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import {
  EmptyContent,
  Loader,
  NameValueTable,
  SectionBox,
  SectionHeader,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, Button, Link, Table, TableCell, TableHead, TableRow } from '@mui/material';
import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { useParams } from 'react-router';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import remarkGfm from 'remark-gfm';
import { getCatalogConfig } from '../../api/catalogConfig';
import { fetchChartDetailFromArtifact } from '../../api/charts';
import { EditorDialog } from './EditorDialog';
import { getTrustAnnouncement, TrustBadges, type TrustMetadata } from './TrustBadges';

const { createRouteURL } = Router;
type ChartDetailsProps = {
  vanillaHelmRepo: string;
};

type ChartDetail = TrustMetadata & {
  name: string;
  description: string;
  logo_image_id?: string; // optional just in case
  readme: string;
  app_version: string;
  maintainers: Array<{ name: string; email: string }>;
  home_url: string;
  package_id: string;
  version: string;
  icon?: string; // used when VANILLA_HELM_REPO
};

/**
 * Displays the details of a chart, including its name, description, maintainers, and readme.
 * The component fetches the chart details from the Artifact repository based on the provided chart name and repository name.
 * It also provides an option to install the chart.
 *
 * @param  props.vanillaHelmRepo - The vanilla Helm repository.
 * @returns The chart details component.
 */
export default function ChartDetails({ vanillaHelmRepo }: ChartDetailsProps) {
  const { t } = useTranslation();
  const { chartName, repoName } = useParams<{ chartName: string; repoName: string }>();
  const chartKey = `${repoName}/${chartName}`;
  const [result, setResult] = useState<{
    key: string;
    chart?: ChartDetail;
    error?: Error;
  } | null>(null);
  const current = result?.key === chartKey ? result : null;
  const chart = current?.chart ?? null;
  const error = current?.error ?? null;
  const [openEditor, setOpenEditor] = useState(false);
  const chartCfg = getCatalogConfig();

  useEffect(() => {
    // Note: This path is not enabled for vanilla helm repo. Please check the following comment in charts/List.tsx
    // TODO: The app-catalog using artifacthub.io loads the details about the chart with an option to install the chart
    //
    // An API to get details about a particular chart is required to achieve this. For example, take a look at the response
    // from https://artifacthub.io/api/v1/packages/helm/grafana/grafana
    // Easiest thing is to fetch index.yaml, get the details for chartName and fill the details
    let ignore = false;

    fetchChartDetailFromArtifact(chartName, repoName)
      .then(response => {
        // A request for a chart we have since navigated away from must not
        // overwrite the details of the chart currently being viewed.
        if (!ignore) {
          setResult({ key: chartKey, chart: response });
        }
      })
      .catch(err => {
        if (!ignore) {
          console.error(`Failed to fetch details for chart ${chartName} in repo ${repoName}:`, err);
          setResult({ key: chartKey, error: err instanceof Error ? err : new Error(String(err)) });
        }
      });

    return () => {
      ignore = true;
    };
  }, [chartName, repoName, chartKey]);

  // Without this the loader below spins forever on a failed fetch, with the
  // reason only in the console. Install is deliberately not offered for a
  // chart whose details could not be read.
  if (error) {
    return (
      <SectionBox title={<SectionHeader title={chartName} />} backLink={createRouteURL('Charts')}>
        <EmptyContent color="error">
          {t('Error fetching chart details {{ error }}', { error: error.message })}
        </EmptyContent>
      </SectionBox>
    );
  }

  return (
    <Box minWidth={0}>
      <Box
        role="status"
        aria-live="polite"
        aria-atomic="true"
        sx={{
          position: 'absolute',
          width: 1,
          height: 1,
          p: 0,
          m: -1,
          overflow: 'hidden',
          clip: 'rect(0 0 0 0)',
          whiteSpace: 'nowrap',
          border: 0,
        }}
      >
        {chart ? getTrustAnnouncement(chart, t) : ''}
      </Box>
      {chart && (
        <EditorDialog
          openEditor={openEditor}
          chart={chart}
          handleEditor={open => {
            setOpenEditor(open);
          }}
          chartProfile={vanillaHelmRepo}
        />
      )}
      <SectionBox
        title={
          <SectionHeader
            title={chartName}
            actions={[
              <Button
                sx={{
                  backgroundColor: '#000',
                  color: 'white',
                  textTransform: 'none',
                  '&:hover': {
                    background: '#605e5c',
                  },
                }}
                onClick={() => {
                  setOpenEditor(true);
                }}
              >
                {t('Install')}
              </Button>,
            ]}
          />
        }
        backLink={createRouteURL('Charts')}
      >
        {!chart ? (
          <Loader title="" />
        ) : (
          <NameValueTable
            rows={[
              {
                name: t('Name'),
                value: (
                  <Box display="flex" alignItems="center">
                    {chart.logo_image_id && (
                      <Box mr={1}>
                        {chartCfg.chartProfile === vanillaHelmRepo ? (
                          <img
                            src={`${chart?.icon || ''}`}
                            width="25"
                            height="25"
                            alt={chart.name}
                          />
                        ) : (
                          <img
                            src={`https://artifacthub.io/image/${chart.logo_image_id}`}
                            width="25"
                            height="25"
                            alt={chart.name}
                          />
                        )}
                      </Box>
                    )}
                    <Box>{chart.name}</Box>
                  </Box>
                ),
              },
              {
                name: t('Trust'),
                value: <TrustBadges chart={chart} variant="details" />,
              },
              {
                name: t('Description'),
                value: (
                  <Box overflow="auto" width="80%">
                    {chart.description}
                  </Box>
                ),
              },
              {
                name: t('App Version'),
                value: chart.app_version,
              },
              {
                name: t('Repository'),
                value: repoName,
              },
              {
                name: t('Maintainers'),
                value: chart?.maintainers?.map(maintainer => (
                  <Box display="flex" alignItems="center" mt={1}>
                    <Box mr={1}>{maintainer.name}</Box>
                    <Box>{maintainer.email}</Box>
                  </Box>
                )),
              },
              {
                name: t('URL'),
                value: (
                  <Link href={chart.home_url} target="_blank">
                    {chart.home_url}
                  </Link>
                ),
              },
            ]}
          />
        )}
      </SectionBox>
      <SectionBox title={t('Readme')}>
        {!chart ? (
          <Loader title="" />
        ) : (
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            children={chart.readme}
            components={{
              // eslint-disable-next-line no-unused-vars
              h1: ({ node, ref, children, ...props }) => <h3 {...props}>{children}</h3>,
              // eslint-disable-next-line no-unused-vars
              h2: ({ node, ref, children, ...props }) => <h4 {...props}>{children}</h4>,
              // eslint-disable-next-line no-unused-vars
              h3: ({ node, ref, children, ...props }) => <h5 {...props}>{children}</h5>,
              // eslint-disable-next-line no-unused-vars
              h4: ({ node, ref, children, ...props }) => <h6 {...props}>{children}</h6>,
              // eslint-disable-next-line no-unused-vars
              h5: ({ node, ref, children, ...props }) => <h6 {...props}>{children}</h6>,
              // eslint-disable-next-line no-unused-vars
              h6: ({ node, ref, children, ...props }) => <h6 {...props}>{children}</h6>,
              // eslint-disable-next-line no-unused-vars
              a: ({ node, ref, ...props }) => <Link {...props} target="_blank" />,
              // eslint-disable-next-line no-unused-vars
              table: ({ node, ref, ...props }: any) => {
                return (
                  <Table
                    {...props}
                    size="small"
                    style={{
                      tableLayout: 'fixed',
                    }}
                  />
                );
              },
              // eslint-disable-next-line no-unused-vars
              thead: ({ node, ref, ...props }: any) => <TableHead {...props} />,
              // eslint-disable-next-line no-unused-vars
              tr: ({ node, ref, ...props }: any) => <TableRow {...props} />,
              // eslint-disable-next-line no-unused-vars
              td: ({ node, ref, ...props }: any) => {
                return <TableCell {...props} style={{ textAlign: 'center', overflow: 'hidden' }} />;
              },
              pre: ({ className, children, ...props }) => {
                return (
                  <pre {...props} className={className}>
                    <Box display="block" width="64vw" my={0.5}>
                      {children}
                    </Box>
                  </pre>
                );
              },
              // eslint-disable-next-line
              code({ node, className, children, ...props }) {
                const match = /language-(\w+)/.exec(className || '');
                return match ? (
                  <SyntaxHighlighter
                    children={String(children).replace(/\n$/, '')}
                    language={match[1]}
                    PreTag="div"
                    {...props}
                  />
                ) : (
                  <code
                    className={className}
                    {...props}
                    style={{
                      overflow: 'auto',
                      width: '10vw',
                      display: 'block',
                    }}
                  >
                    {children}
                  </code>
                );
              },
            }}
          />
        )}
      </SectionBox>
    </Box>
  );
}
