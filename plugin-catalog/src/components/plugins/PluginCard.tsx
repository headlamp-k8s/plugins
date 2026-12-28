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

import { Icon, InlineIcon } from '@iconify/react';
import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { Link as HeadlampRouterLink } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import {
  Box,
  Card,
  CardActionArea,
  CardActions,
  CardContent,
  CardMedia,
  Divider,
  Link,
  Tooltip,
  Typography,
} from '@mui/material';
import type { ComponentType, SVGProps } from 'react';
import { PluginPackage } from './List';
import PluginIcon from './plugin-icon.svg';

export interface PluginCardProps {
  plugin: PluginPackage;
}

export function PluginCard(props: PluginCardProps) {
  const { plugin } = props;
  const { t } = useTranslation();
  const PluginIconAsset = PluginIcon as unknown as ComponentType<SVGProps<SVGSVGElement>> | string;

  return (
    <Box
      sx={{
        width: { xs: '100%', sm: 'calc(50% - 8px)', md: 'calc(33.333% - 10.667px)' },
        minWidth: 0,
        m: 0,
      }}
    >
      <Card
        sx={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <CardActionArea
          component={HeadlampRouterLink}
          routeName="/plugin-catalog/:repoName/:pluginName"
          params={{ repoName: plugin.repository?.name, pluginName: plugin.name }}
          sx={{
            flexGrow: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'stretch',
            justifyContent: 'flex-start',
          }}
        >
          <Box
            height="60px"
            display="flex"
            alignItems="center"
            marginTop="15px"
            justifyContent="space-between"
          >
            {plugin.logo_image_id ? (
              <CardMedia
                image={`https://artifacthub.io/image/${plugin.logo_image_id}`}
                sx={{
                  width: '60px',
                  margin: '1rem',
                  alignSelf: 'flex-start',
                }}
                component="img"
                alt={`${plugin.display_name || plugin.name} logo`}
              />
            ) : typeof PluginIconAsset === 'string' ? (
              <CardMedia
                image={PluginIconAsset}
                sx={{
                  width: '60px',
                  height: '60px',
                  margin: '1rem',
                  alignSelf: 'flex-start',
                }}
                component="img"
                alt={`${plugin.display_name || plugin.name} logo`}
              />
            ) : (
              <PluginIconAsset
                style={{
                  height: '60px',
                  width: '60px',
                  margin: '1rem',
                  alignSelf: 'flex-start',
                }}
              />
            )}
            <Box
              display="flex"
              alignItems="center"
              justifyContent="space-around"
              marginRight="10px"
            >
              {(plugin.official || plugin.repository.official) && (
                <Tooltip title={t('Official Chart')}>
                  <Icon
                    icon="mdi:star-circle"
                    style={{
                      marginLeft: '0.5em',
                      fontSize: '22px',
                    }}
                  />
                </Tooltip>
              )}
              {plugin.repository.verified_publisher && (
                <Tooltip title={t('Verified Publisher')}>
                  <Icon
                    icon="mdi:check-decagram"
                    style={{
                      marginLeft: '0.5em',
                      fontSize: '22px',
                    }}
                  />
                </Tooltip>
              )}
            </Box>
          </Box>
          <CardContent
            sx={{
              margin: '1rem 0rem',
              paddingTop: 0,
              paddingBottom: 0,
              marginBottom: 0,
              width: '100%',
            }}
          >
            <Box
              sx={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              <Typography
                component="div"
                variant="h5"
                sx={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {(() => {
                  const displayName = plugin.display_name || plugin.name || '';
                  const needsTooltip = displayName.length > 20;
                  const textSpan = (
                    <Box component="span" sx={{ display: 'inline-block' }}>
                      {displayName}
                    </Box>
                  );
                  return needsTooltip ? (
                    <Tooltip title={displayName}>{textSpan}</Tooltip>
                  ) : (
                    textSpan
                  );
                })()}
              </Typography>
            </Box>
            <Box display="flex" justifyContent="space-between" my={1}>
              <Typography>v{plugin.version}</Typography>
            </Box>
            <Divider />
            <Box mt={1}>
              <Typography component="div">
                {(() => {
                  const desc = plugin?.description || '';
                  const needsTooltip = desc.length >= 180;
                  const content = (
                    <Box
                      component="span"
                      sx={theme => ({
                        display: 'block',
                        lineHeight: '1.2',
                        maxHeight: 'calc(1.2em * 5)', // max 5 lines
                        overflow: 'hidden',
                        position: 'relative',
                        // Add a subtle fade at the bottom so users know the text is truncated.
                        '&::after': needsTooltip && {
                          content: '""',
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          bottom: 0,
                          height: '1.2em',
                          pointerEvents: 'none',
                          background: `linear-gradient(to bottom, rgba(0,0,0,0), ${theme.palette.background.paper})`,
                        },
                      })}
                    >
                      {desc}
                    </Box>
                  );

                  return needsTooltip ? <Tooltip title={desc}>{content}</Tooltip> : content;
                })()}
              </Typography>
            </Box>
          </CardContent>
        </CardActionArea>
        <CardActions
          sx={{
            justifyContent: 'space-between',
            padding: '14px',
          }}
        >
          <Box
            sx={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {plugin?.repository && (
              <>
                <InlineIcon icon="mdi:building" />{' '}
                <Link href={plugin.repository.url} target="_blank" rel="noopener noreferrer">
                  {plugin.repository.organization_name || plugin.repository.name}
                </Link>
              </>
            )}
          </Box>
          {plugin.isInstalled && (
            <Typography>
              {plugin.isUpdateAvailable ? t('Update available') : t('Installed')}
            </Typography>
          )}
        </CardActions>
      </Card>
    </Box>
  );
}
