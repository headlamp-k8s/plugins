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

import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { ActionButton, ConfirmDialog } from '@kinvolk/headlamp-plugin/lib/components/common';
import { KubeObject } from '@kinvolk/headlamp-plugin/lib/lib/k8s/cluster';
import { useSnackbar } from 'notistack';
import React from 'react';
import { useSource } from '../sources/Source';

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function ForceReconciliationAction(props) {
  const { t } = useTranslation();
  const { enqueueSnackbar } = useSnackbar();
  const [open, setOpen] = React.useState<boolean>(false);
  const { resource } = props;

  return (
    <>
      <ActionButton
        description={
          resource.jsonData.spec.force
            ? t('Disable force reconciliation for {{name}}', { name: resource.metadata.name })
            : t('Enable force reconciliation for {{name}}', { name: resource.metadata.name })
        }
        icon={resource.jsonData.spec.force ? 'mdi:invoice-text-remove' : 'mdi:invoice-text-new'}
        onClick={() => {
          setOpen(true);
        }}
      />
      <ConfirmDialog
        // @ts-ignore -- Remove this once mui types are working, related to wildcard paths in plugins-tsconfig.json
        open={open}
        handleClose={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          const patch = resource.constructor.apiEndpoint.patch;
          patch(
            {
              spec: {
                force: !resource.jsonData.spec.force,
              },
            },
            resource.jsonData.metadata.namespace,
            resource.jsonData.metadata.name
          )
            .then(response => {
              enqueueSnackbar(
                response.spec.force
                  ? t('Successfully enabled force reconciliation for {{name}}', {
                      name: resource.metadata.name,
                    })
                  : t('Successfully disabled force reconciliation for {{name}}', {
                      name: resource.metadata.name,
                    }),
                { variant: 'success' }
              );
            })
            .catch(error => {
              enqueueSnackbar(t('Error: {{error}}', { error: formatError(error) }), {
                variant: 'error',
              });
            });
        }}
        title={
          resource.jsonData.spec.force
            ? t('Disable Force Reconciliation')
            : t('Enable Force Reconciliation')
        }
        description={
          resource.jsonData.spec.force
            ? t('Are you sure you want to disable force reconciliation for {{name}}?', {
                name: resource.metadata.name,
              })
            : t('Are you sure you want to enable force reconciliation for {{name}}?', {
                name: resource.metadata.name,
              })
        }
      />
    </>
  );
}

function SuspendAction(props) {
  const { t } = useTranslation();
  const { enqueueSnackbar } = useSnackbar();
  const { resource } = props;
  const [open, setOpen] = React.useState<boolean>(false);

  if (resource?.jsonData?.spec?.suspend) {
    return null;
  }
  return (
    <>
      <ActionButton
        description={t('Suspend')}
        icon={'mdi:pause'}
        onClick={() => {
          setOpen(true);
        }}
      />
      <ConfirmDialog
        // @ts-ignore
        open={open}
        handleClose={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          const patch = resource.constructor.apiEndpoint.patch;
          patch(
            {
              spec: {
                suspend: true,
              },
            },
            resource.jsonData.metadata.namespace,
            resource.jsonData.metadata.name
          )
            .then(response => {
              if (response.spec.suspend) {
                enqueueSnackbar(
                  t('Successfully suspended reconciliation for {{name}}', {
                    name: resource.metadata.name,
                  }),
                  { variant: 'success' }
                );
              } else {
                enqueueSnackbar(
                  t('Failed to suspend reconciliation for {{name}}', {
                    name: resource.metadata.name,
                  }),
                  {
                    variant: 'error',
                  }
                );
              }
            })
            .catch(error => {
              enqueueSnackbar(
                t('Failed to suspend reconciliation for {{name}}: {{error}}', {
                  name: resource.metadata.name,
                  error: formatError(error),
                }),
                { variant: 'error' }
              );
            });
        }}
        title={t('Suspend Reconciliation')}
        description={t('Are you sure you want to suspend reconciliation for {{name}}?', {
          name: resource?.jsonData.metadata.name,
        })}
      />
    </>
  );
}

function ResumeAction(props) {
  const { t } = useTranslation();
  const { resource } = props;
  const { enqueueSnackbar } = useSnackbar();
  if (!resource.jsonData.spec.suspend) {
    return null;
  }
  return (
    <ActionButton
      description={t('Resume')}
      icon={'mdi:play'}
      onClick={() => {
        const patch = resource.constructor.apiEndpoint.patch;
        patch(
          {
            spec: {
              suspend: false,
            },
          },
          resource.jsonData.metadata.namespace,
          resource.jsonData.metadata.name
        )
          .then(response => {
            if (!response.spec.suspend) {
              enqueueSnackbar(
                t('Successfully resumed reconciliation for {{name}}', {
                  name: response.metadata.name,
                }),
                {
                  variant: 'success',
                }
              );
            } else {
              enqueueSnackbar(
                t('Failed to resume reconciliation for {{name}}', {
                  name: response.metadata.name,
                }),
                {
                  variant: 'error',
                }
              );
            }
          })
          .catch(error => {
            enqueueSnackbar(
              t('Failed to resume reconciliation for {{name}}: {{error}}', {
                name: resource.metadata.name,
                error: formatError(error),
              }),
              { variant: 'error' }
            );
          });
      }}
    />
  );
}

export function syncRequest(resource: KubeObject, enqueueSnackbar, date, force = false) {
  const name = resource.jsonData.metadata.name;

  const annotations: Record<string, string> = {
    ...resource.jsonData?.metadata?.annotations,
    'reconcile.fluxcd.io/requestedAt': date,
  };

  if (force) {
    annotations['reconcile.fluxcd.io/forceAt'] = date;
  }

  const patch = (resource.constructor as any).apiEndpoint.patch;
  return patch(
    {
      metadata: {
        annotations,
      },
    },
    resource.jsonData.metadata.namespace,
    name
  );
}

function SyncAction(props) {
  const { t } = useTranslation();
  const { resource } = props;
  const { enqueueSnackbar } = useSnackbar();

  return (
    <ActionButton
      description={t('Sync')}
      icon={'mdi:sync'}
      onClick={() => {
        const date = new Date().toISOString();
        enqueueSnackbar(t('Starting sync for {{name}}', { name: resource.metadata.name }), {
          variant: 'info',
        });
        syncRequest(resource, enqueueSnackbar, date).then(() => {
          const get = resource.constructor.apiEndpoint.get;
          let isResourceSynced = false;
          get(resource.metadata.namespace, resource.metadata.name, newResource => {
            if (newResource.status.lastHandledReconcileAt === date && !isResourceSynced) {
              enqueueSnackbar(t('Successfully synced {{name}}', { name: resource.metadata.name }), {
                variant: 'success',
              });
              isResourceSynced = true;
            }
          }).catch(error => {
            enqueueSnackbar(
              t('Failed to sync {{name}}: {{error}}', {
                name: resource.metadata.name,
                error: formatError(error),
              }),
              {
                variant: 'error',
              }
            );
          });
        });
      }}
    />
  );
}

function SyncWithSourceAction(props) {
  const { t } = useTranslation();
  const { resource } = props;
  const { enqueueSnackbar } = useSnackbar();
  const source = useSource(resource);

  if (!source) return null;

  return (
    <ActionButton
      description={t('Sync with source')}
      onClick={() => {
        enqueueSnackbar(t('Starting sync for source {{name}}', { name: source.metadata.name }), {
          variant: 'info',
        });
        const date = new Date().toISOString();
        syncRequest(source, enqueueSnackbar, date).then(() => {
          const get = (source.constructor as any).apiEndpoint.get;
          let isSourceSynced = false;
          get(source.metadata.namespace, source.metadata.name, newSource => {
            if (newSource.status.lastHandledReconcileAt === date && !isSourceSynced) {
              enqueueSnackbar(
                t('Successfully synced source {{name}}', { name: source.metadata.name }),
                {
                  variant: 'success',
                }
              );
              isSourceSynced = true;
              enqueueSnackbar(
                t('Now starting sync for {{name}}', { name: resource.metadata.name }),
                {
                  variant: 'info',
                }
              );
              syncRequest(resource, enqueueSnackbar, date).then(() => {
                const getResource = resource.constructor.apiEndpoint.get;
                let isResourceSynced = false;
                getResource(resource.metadata.namespace, resource.metadata.name, newResource => {
                  if (newResource.status.lastHandledReconcileAt === date && !isResourceSynced) {
                    enqueueSnackbar(
                      t('Successfully synced {{name}}', { name: resource.metadata.name }),
                      {
                        variant: 'success',
                      }
                    );
                    isResourceSynced = true;
                  }
                });
              });
            }
          }).catch(error => {
            enqueueSnackbar(
              t('Failed to sync source {{name}}: {{error}}', {
                name: source.metadata.name,
                error: formatError(error),
              }),
              {
                variant: 'error',
              }
            );
          });
        });
      }}
      icon="mdi:file-sync"
    />
  );
}

function SyncWithoutSourceAction(props) {
  const { t } = useTranslation();
  const { resource } = props;
  const { enqueueSnackbar } = useSnackbar();
  return (
    <ActionButton
      description={t('Sync without source')}
      onClick={() => {
        const date = new Date().toISOString();
        syncRequest(resource, enqueueSnackbar, date).then(() => {
          const date = new Date().toISOString();
          enqueueSnackbar(t('Starting sync for {{name}}', { name: resource.metadata.name }), {
            variant: 'info',
          });
          syncRequest(resource, enqueueSnackbar, date).then(() => {
            const get = resource.constructor.apiEndpoint.get;
            let isResourceSynced = false;
            get(resource.metadata.namespace, resource.metadata.name, newResource => {
              if (newResource.status.lastHandledReconcileAt === date && !isResourceSynced) {
                enqueueSnackbar(
                  t('Successfully synced {{name}}', { name: resource.metadata.name }),
                  {
                    variant: 'success',
                  }
                );
                isResourceSynced = true;
              }
            }).catch(error => {
              enqueueSnackbar(
                t('Failed to sync {{name}}: {{error}}', {
                  name: resource.metadata.name,
                  error: formatError(error),
                }),
                {
                  variant: 'error',
                }
              );
            });
          });
        });
      }}
      icon="mdi:sync"
    />
  );
}

function ForceSyncAction(props: { resource: KubeObject }) {
  const { t } = useTranslation();
  const { resource } = props;
  const { enqueueSnackbar } = useSnackbar();
  const [open, setOpen] = React.useState<boolean>(false);

  return (
    <>
      <ActionButton
        description={t('Force Sync')}
        icon="mdi:sync-alert"
        onClick={() => {
          setOpen(true);
        }}
      />
      <ConfirmDialog
        // @ts-ignore
        open={open}
        handleClose={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          const date = new Date().toISOString();
          enqueueSnackbar(t('Starting force sync for {{name}}', { name: resource.metadata.name }), {
            variant: 'info',
          });
          syncRequest(resource, enqueueSnackbar, date, true)
            .then(() => {
              enqueueSnackbar(
                t('Successfully requested force sync for {{name}}', {
                  name: resource.metadata.name,
                }),
                {
                  variant: 'success',
                }
              );
            })
            .catch(error => {
              enqueueSnackbar(
                t('Failed to force sync {{name}}: {{error}}', {
                  name: resource.metadata.name,
                  error: formatError(error),
                }),
                {
                  variant: 'error',
                }
              );
            });
        }}
        title={t('Force Sync')}
        description={t(
          'Are you sure you want to force reconciliation for {{name}}? This will trigger resource replacement.',
          { name: resource.metadata.name }
        )}
      />
    </>
  );
}

export {
  SuspendAction,
  ResumeAction,
  SyncAction,
  SyncWithSourceAction,
  SyncWithoutSourceAction,
  ForceReconciliationAction,
  ForceSyncAction,
};
