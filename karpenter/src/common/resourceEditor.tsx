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

import { clusterAction, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { apply } from '@kinvolk/headlamp-plugin/lib/ApiProxy';
import { ConfirmButton, Dialog, DialogProps } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { getCluster } from '@kinvolk/headlamp-plugin/lib/Utils';
import { DiffEditor } from '@monaco-editor/react';
import { Alert, Box, Button, DialogActions, DialogContent, Typography } from '@mui/material';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import yaml from 'js-yaml';
import React, { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useCloudProviderDetection } from '../hook/useCloudProviderDetection';
import { getSchemaKey, KARPENTER_SCHEMAS } from '../schemas';

/**
 * Props for the DiffEditorDialog component.
 */
export interface DiffEditorDialogProps extends Omit<DialogProps, 'resource'> {
  /**
   * The Kubernetes resource object being edited.
   * Contains the resource's metadata and specifications.
   */
  resource: KubeObjectInterface;
  /**
   * The original YAML content before any edits.
   * Used as the left side of the diff comparison.
   */
  originalYaml: string;
  /**
   * The modified YAML content to compare against the original.
   * Used as the right side of the diff comparison.
   */
  modifiedYaml: string;
  /**
   * Controls the visibility of the dialog.
   */
  open: boolean;
  /**
   * Callback function invoked when the dialog is closed.
   */
  onClose: () => void;
  /**
   * Custom save handler function.
   * Can be:
   * - A function: Custom save logic
   * - 'default': Use built-in save logic
   * - null: Read-only mode
   */
  onSave?: ((...args: any[]) => void) | 'default' | null;
  /**
   * Custom label for the save button.
   * Defaults to 'Save & Apply' if not provided.
   */
  saveLabel?: string;
  /**
   * Error message to display in the dialog.
   * Typically shown when save operations fail.
   */
  errorMessage?: string;
  /**
   * Custom title for the dialog.
   * Defaults to "Config Editor: {resourceName}" if not provided.
   */
  title?: string;
  /**
   * Custom actions to display in the dialog.
   */
  actions?: React.ReactNode[];
  /**
   * JSON schema identifier for validation.
   */
  schema?: string;
  /**
   * Cloud provider override (optional).
   */
  cloudProvider?: string;
}

export function DiffEditorDialog({
  resource,
  originalYaml,
  modifiedYaml,
  open,
  onClose,
  onSave = 'default',
  saveLabel,
  errorMessage,
  title,
  schema,
  cloudProvider: providedCloudProvider,
  ...other
}: DiffEditorDialogProps) {
  const { t } = useTranslation();
  const [currentModifiedYaml, setCurrentModifiedYaml] = useState(modifiedYaml);
  const [error, setError] = useState('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const theme = localStorage.getItem('headlampThemePreference');
  const dispatch = useDispatch();
  const editorRef = useRef<any>(null);

  const { cloudProvider: detectedCloudProvider } = useCloudProviderDetection();

  const activeCloudProvider = providedCloudProvider || detectedCloudProvider;

  const ajv = React.useMemo(() => {
    const instance = new Ajv({ allErrors: true });
    addFormats(instance);
    return instance;
  }, []);

  const determineSchemaKey = React.useCallback(() => {
    if (schema) {
      return schema;
    }

    if (activeCloudProvider) {
      return getSchemaKey(activeCloudProvider);
    }

    return 'NodeClass-schema';
  }, [schema, modifiedYaml, activeCloudProvider]);

  const karpenterValidate = React.useMemo(() => {
    const schemaKey = determineSchemaKey();

    const schemaToUse = KARPENTER_SCHEMAS[schemaKey];
    if (!schemaToUse) {
      return null;
    }

    return ajv.compile(schemaToUse);
  }, [ajv, determineSchemaKey]);

  useEffect(() => {
    setCurrentModifiedYaml(modifiedYaml);
    validateContent(modifiedYaml);
  }, [modifiedYaml, open, karpenterValidate]);

  const validateContent = (yamlContent: string) => {
    if (!karpenterValidate) {
      setValidationErrors([t('Schema validation not available')]);
      return false;
    }

    try {
      const docs = yaml.loadAll(yamlContent);
      const ajvErrors: string[] = [];

      docs.forEach((doc: any, index: number) => {
        if (!doc || typeof doc !== 'object') {
          ajvErrors.push(t('Document {{index}} is not a valid object.', { index: index + 1 }));
          return;
        }

        const valid = karpenterValidate(doc);
        if (!valid && karpenterValidate.errors) {
          karpenterValidate.errors.forEach(err => {
            const path = err.instancePath || '/';
            ajvErrors.push(
              t('Document {{index}} [{{path}}]: {{message}}', {
                index: index + 1,
                path,
                message: err.message,
              })
            );
          });
        }
      });

      setValidationErrors(ajvErrors);
      return ajvErrors.length === 0;
    } catch (e) {
      setValidationErrors([t('Invalid YAML: {{message}}', { message: (e as Error).message })]);
      return false;
    }
  };

  const handleSave = () => {
    if (validationErrors.length > 0) {
      setError(t('Please fix validation errors before saving'));
      return;
    }

    if (typeof onSave === 'function') {
      onSave(currentModifiedYaml);
    } else if (onSave === 'default') {
      try {
        const newItemDefs = yaml.loadAll(currentModifiedYaml) as KubeObjectInterface[];
        const validItems = newItemDefs.filter(obj => !!obj);

        if (validItems.length === 0) {
          setError(t('No valid YAML content to apply'));
          return;
        }

        const resourceNames = validItems.map(item => item.metadata.name);
        const clusterName = getCluster() || '';

        dispatch(
          // @todo: this should not use redux dispatch but a plugin API instead.
          // @ts-ignore
          clusterAction(() => applyFunc(validItems, clusterName), {
            startMessage: t('Applying {{names}}…', { names: resourceNames.join(',') }),
            cancelledMessage: t('Cancelled applying {{names}}', {
              names: resourceNames.join(','),
            }),
            successMessage: t('Applied {{names}}.', { names: resourceNames.join(',') }),
            errorMessage: t('Failed to apply {{names}}.', { names: resourceNames.join(',') }),
            cancelUrl: location.pathname,
          })
        );

        onClose();
      } catch (e) {
        setError(t('Error applying configuration: {{message}}', { message: (e as Error).message }));
      }
    }
  };

  const applyFunc = async (newItems: KubeObjectInterface[], clusterName: string) => {
    await Promise.allSettled(newItems.map(newItem => apply(newItem, clusterName))).then(
      (values: any) => {
        values.forEach((value: any, index: number) => {
          if (value.status === 'rejected') {
            const errorDetail =
              value.reason?.message ||
              t('Failed to apply {{kind}} {{name}}', {
                kind: newItems[index].kind,
                name: newItems[index].metadata.name,
              });
            setError(errorDetail);
            throw new Error(errorDetail);
          }
        });
      }
    );
  };

  const handleEditorChange = (value: string | undefined) => {
    const newValue = value || '';
    setCurrentModifiedYaml(newValue);
    validateContent(newValue);
  };

  const isReadOnly = () => onSave === null;

  let dialogTitle = title;
  if (!dialogTitle && resource) {
    const itemName = resource.metadata?.name;
    const cloudProviderDisplay = activeCloudProvider === 'AZURE' ? 'Azure' : 'AWS';
    dialogTitle = t('Config Editor ({{provider}}): {{name}}', {
      provider: cloudProviderDisplay,
      name: itemName,
    });
  }

  return (
    <Dialog
      title={dialogTitle}
      open={open}
      maxWidth="lg"
      fullWidth
      onClose={onClose}
      scroll="paper"
      withFullScreen
      {...other}
    >
      <DialogContent sx={{ height: '80%', overflowY: 'hidden' }}>
        {(validationErrors.length > 0 || error) && (
          <Box sx={{ mb: 2 }}>
            <Alert severity="error">
              <Typography variant="subtitle2">{t('Validation Issues:')}</Typography>
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                {validationErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
                {error && !validationErrors.includes(error) && <li>{error}</li>}
              </ul>
            </Alert>
          </Box>
        )}

        <DiffEditor
          height="70vh"
          language="yaml"
          theme={theme === 'dark' ? 'vs-dark' : 'light'}
          original={originalYaml}
          modified={currentModifiedYaml}
          options={{
            readOnly: isReadOnly(),
            renderSideBySide: true,
            originalEditable: false,
            lineNumbers: 'on',
            minimap: { enabled: true },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            diffWordWrap: 'on',
            glyphMargin: true,
          }}
          onMount={editor => {
            editorRef.current = editor;
            const modifiedModel = editor.getModel()?.modified;
            if (modifiedModel) {
              modifiedModel.onDidChangeContent(() => {
                handleEditorChange(modifiedModel.getValue());
              });
            }
          }}
        />
      </DialogContent>
      <DialogActions>
        {!isReadOnly() && (
          <ConfirmButton
            disabled={modifiedYaml === currentModifiedYaml}
            color="secondary"
            variant="contained"
            aria-label={t('Undo')}
            onConfirm={() => {
              setCurrentModifiedYaml(modifiedYaml);
              validateContent(modifiedYaml);
            }}
            confirmTitle={t('Are you sure?')}
            confirmDescription={t(
              'This will discard your changes in the editor. Do you want to proceed?'
            )}
          >
            {t('Undo Changes')}
          </ConfirmButton>
        )}
        <div style={{ flex: '1 0 0' }} />
        {errorMessage && !validationErrors.includes(errorMessage) && (
          <Typography color="error">{errorMessage}</Typography>
        )}
        <div style={{ flex: '1 0 0' }} />
        <Button onClick={onClose} color="secondary" variant="contained">
          {t('Close')}
        </Button>
        {!isReadOnly() && (
          <Button
            onClick={handleSave}
            color="primary"
            variant="contained"
            disabled={modifiedYaml === currentModifiedYaml || validationErrors.length > 0}
          >
            {saveLabel || t('Save & Apply')}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
