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

import { DetailsGrid } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { SectionBox } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Box, Chip, Paper, Typography } from '@mui/material';
import { useParams } from 'react-router-dom';
import { Topology } from '../../resources/topology';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';

export default function TopologyDetail(props: { name?: string; cluster?: string }) {
  const params = useParams<{ name: string }>();
  const { name = params.name, cluster } = props;

  return (
    <KueueAdminResourceAccess
      resourceClass={Topology}
      resourceLabel="Topologies"
      verb="get"
      cluster={cluster}
      accessDescription="Kueue Topologies define node and hardware hierarchy levels for Topology-Aware Scheduling (TAS)."
    >
      <DetailsGrid
        resourceType={Topology}
        name={name}
        cluster={cluster}
        withEvents
        extraInfo={item =>
          item
            ? [
                {
                  name: 'Total Levels',
                  value: item.levelsCount,
                },
                {
                  name: 'Levels Chain',
                  value: item.levelsDisplay,
                },
              ]
            : []
        }
        extraSections={item =>
          item && item.levels.length > 0
            ? [
                {
                  id: 'topology-levels',
                  section: (
                    <SectionBox title="Topology Levels Hierarchy">
                      <Box display="flex" flexDirection="column" gap={2} mt={1}>
                        {item.levels.map((lvl, index) => (
                          <Paper
                            key={lvl.nodeLabel || index}
                            variant="outlined"
                            sx={{
                              p: 2,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <Box display="flex" alignItems="center" gap={1.5}>
                              <Chip
                                label={`Level ${index + 1}`}
                                color="primary"
                                size="small"
                                variant="outlined"
                              />
                              <Typography variant="subtitle1" fontWeight="bold">
                                {lvl.nodeLabel || 'Unnamed Level'}
                              </Typography>
                            </Box>
                            <Box display="flex" alignItems="center" gap={1}>
                              <Typography variant="body2" color="text.secondary">
                                Node Label:
                              </Typography>
                              <Chip
                                label={lvl.nodeLabel || 'None'}
                                size="small"
                                sx={{ fontFamily: 'monospace' }}
                              />
                            </Box>
                          </Paper>
                        ))}
                      </Box>
                    </SectionBox>
                  ),
                },
              ]
            : []
        }
      />
    </KueueAdminResourceAccess>
  );
}
