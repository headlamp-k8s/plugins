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
import { Dialog, Loader } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import Editor from '@monaco-editor/react';
import {
  Box,
  Button,
  Checkbox,
  DialogActions,
  DialogContent,
  FormControlLabel,
  TextField,
} from '@mui/material';
import { Autocomplete } from '@mui/material';
import _ from 'lodash';
import { useSnackbar } from 'notistack';
import { useEffect, useRef, useState } from 'react';
import semver from 'semver';
import { fetchChart, getActionStatus, upgradeRelease } from '../../api/releases';
import { APP_CATALOG_HELM_REPOSITORY } from '../../constants/catalog';
import { errorMessage, jsonToYAML, yamlToJSON } from '../../helpers';

/**
 * EditorDialog component for displaying and editing Helm release configurations.
 *
 * @param props - Component properties.
 * @param props.openEditor - Whether the editor dialog is open.
 * @param props.handleEditor - Callback function to handle editor dialog state.
 * @param props.releaseName - Name of the Helm release.
 * @param props.releaseNamespace - Namespace of the Helm release.
 * @param props.release - Helm release object.
 * @param props.isUpdateRelease - Whether the release is being updated.
 * @param props.handleUpdate - Callback function to handle release update.
 */
export function EditorDialog(props: {
  openEditor: boolean;
  handleEditor: (open: boolean) => void;
  releaseName: string;
  releaseNamespace: string;
  release: any;
  isUpdateRelease: boolean;
  handleUpdate: () => void;
}) {
  const {
    openEditor,
    handleEditor,
    releaseName,
    releaseNamespace,
    release,
    isUpdateRelease,
    handleUpdate,
  } = props;
  const { t } = useTranslation();
  const themeName = localStorage.getItem('headlampThemePreference');
  const { enqueueSnackbar } = useSnackbar();
  const [valuesToShow, setValuesToShow] = useState<Record<string, unknown>>(() =>
    release ? Object.assign({}, release.chart?.values, release.config) : {}
  );
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    release ? Object.assign({}, release.chart?.values, release.config) : {}
  );
  const [userValues, setUserValues] = useState<Record<string, unknown>>(() =>
    release ? { ...release.config } : {}
  );
  const [isUserValues, setIsUserValues] = useState(false);
  const [releaseUpdateDescription, setReleaseUpdateDescription] = useState('');
  const [upgradeLoading, setUpgradeLoading] = useState(false);
  const checkBoxRef = useRef(null);
  const [isFormSubmitting, setIsFormSubmitting] = useState(false);
  const [versions, setVersions] = useState([]);
  const [selectedVersion, setSelectedVersion] = useState<{
    value: string;
    title: string;
    version: string;
  }>();
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!release) return;
    let isMounted = true;

    if (isUpdateRelease) {
      const fetchChartVersions = async () => {
        let response;
        let error: Error | null = null;
        try {
          const metadataName =
            release.chart.metadata.name === APP_CATALOG_HELM_REPOSITORY
              ? '/' + release.chart.metadata.name
              : release.chart.metadata.name;
          response = await fetchChart(metadataName);
        } catch (err) {
          error = err;
        }

        if (!isMounted) {
          return;
        }

        if (!!error) {
          enqueueSnackbar(
            t('Error fetching chart versions: {{ message }}', { message: error.message }),
            {
              variant: 'error',
              autoHideDuration: 5000,
            }
          );
          return;
        }

        setIsLoading(false);
        const charts = response.charts;
        // sort by semantic versioning
        const chartsCopy = _.cloneDeep(charts).sort((a: any, b: any) => {
          let compareValue = semver.compare(semver.coerce(a.version), semver.coerce(b.version));
          if (compareValue === 0) {
            compareValue = a.version.localeCompare(b.version);
          }
          // Return the negative value for descending order without another pass
          return -compareValue;
        });
        setVersions(
          chartsCopy.map((chart: any) => ({
            title: `${chart.name} v${chart.version}`,
            value: chart.name,
            version: chart.version,
          }))
        );
      };

      setIsLoading(true);
      fetchChartVersions();
    }

    return () => {
      isMounted = false;
    };
  }, [isUpdateRelease, release]);

  useEffect(() => {
    if (!release) return;
    const merged = Object.assign({}, release.chart?.values, release.config);
    setValuesToShow({ ...merged });
    setValues({ ...merged });
    setUserValues({ ...release.config });
  }, [release]);

  if (!release) return null;

  function handleValueChange(event: any) {
    if (event.target.checked) {
      setValuesToShow(userValues);
    } else {
      setValuesToShow(values);
    }
    setIsUserValues(event.target.checked);
  }

  function checkUpgradeStatus() {
    setTimeout(() => {
      getActionStatus(releaseName, 'upgrade')
        .then((response: any) => {
          if (response.status === 'processing') {
            checkUpgradeStatus();
          } else if (response.status && response.status === 'failed') {
            enqueueSnackbar(
              t('Error upgrading release {{ releaseName }} {{ message }}', {
                releaseName,
                message: response.message,
              }),
              {
                variant: 'error',
                autoHideDuration: 5000,
              }
            );
            handleEditor(false);
            setUpgradeLoading(false);
          } else if (!response.status || response.status !== 'success') {
            enqueueSnackbar(t('Error upgrading release {{ releaseName }}', { releaseName }), {
              variant: 'error',
              autoHideDuration: 5000,
            });
            handleEditor(false);
          } else {
            enqueueSnackbar(t('Release {{ releaseName }} upgraded successfully', { releaseName }), {
              variant: 'success',
              autoHideDuration: 5000,
            });
            handleEditor(false);
            setUpgradeLoading(false);
            handleUpdate();
          }
        })
        .catch(() => {
          setUpgradeLoading(false);
          handleEditor(false);
        });
    }, 1000);
  }

  function upgradeReleaseHandler() {
    setIsFormSubmitting(true);
    if (!releaseUpdateDescription) {
      enqueueSnackbar(t('Please add release description'), {
        variant: 'error',
        autoHideDuration: 5000,
      });
      return;
    }
    if (!selectedVersion) {
      enqueueSnackbar(t('Please select a version'), {
        variant: 'error',
        autoHideDuration: 5000,
      });
      return;
    }
    setUpgradeLoading(true);
    const defaultValuesJSON = values;
    const userValuesJSON = userValues;
    // find default values diff
    const chartDefaultValuesDiff = _.omitBy(defaultValuesJSON, (value, key) =>
      _.isEqual(value, (release.chart.values || {})[key])
    );

    // find user values diff
    const chartUserValuesDiff = _.omitBy(userValuesJSON, (value, key) =>
      _.isEqual(value, (release.config || {})[key])
    );
    const chartValuesDIFF = Object.assign({}, chartDefaultValuesDiff, chartUserValuesDiff);
    const chartYAML = btoa(unescape(encodeURIComponent(jsonToYAML(chartValuesDIFF))));
    upgradeRelease(
      releaseName,
      releaseNamespace,
      chartYAML,
      selectedVersion.value,
      releaseUpdateDescription,
      selectedVersion.version
    )
      .then(() => {
        enqueueSnackbar(
          t('Upgrade request for release {{ releaseName }} sent successfully', { releaseName }),
          {
            variant: 'info',
          }
        );
        handleEditor(false);
        checkUpgradeStatus();
      })
      .catch(error => {
        setUpgradeLoading(false);
        handleEditor(false);
        enqueueSnackbar(
          t('Error upgrading release {{ releaseName }} {{ message }}', {
            releaseName,
            message: errorMessage(error),
          }),
          {
            variant: 'error',
            autoHideDuration: 5000,
          }
        );
      });
  }

  function handleEditorChange(value: string) {
    if (checkBoxRef?.current?.checked) {
      setUserValues(yamlToJSON(value));
    } else {
      setValues(yamlToJSON(value));
    }
  }

  return (
    <Dialog
      open={openEditor}
      maxWidth="lg"
      fullWidth
      withFullScreen
      style={{
        overflow: 'hidden',
      }}
      onClose={() => handleEditor(false)}
      title={`Release Name: ${releaseName} / Namespace: ${releaseNamespace}`}
    >
      {isLoading ? (
        <Loader title={t('Loading Chart Versions')} />
      ) : (
        <>
          <Box display="flex" p={2} pt={0}>
            <Box ml={2}>
              {isUpdateRelease && (
                <TextField
                  id="release-description"
                  style={{
                    width: '20vw',
                  }}
                  error={isFormSubmitting && !releaseUpdateDescription}
                  label={t('Release Description')}
                  value={releaseUpdateDescription}
                  onChange={event => setReleaseUpdateDescription(event.target.value)}
                />
              )}
            </Box>
            {isUpdateRelease && (
              <Box ml={2}>
                <Autocomplete
                  style={{
                    width: '20vw',
                  }}
                  options={versions}
                  getOptionLabel={option => option.version}
                  value={selectedVersion}
                  onChange={(
                    event,
                    newValue: { value: string; title: string; version: string }
                  ) => {
                    setSelectedVersion(newValue);
                  }}
                  renderInput={params => (
                    <TextField
                      {...params}
                      label={t('Versions')}
                      placeholder={t('Select Version')}
                      error={isFormSubmitting && !selectedVersion}
                    />
                  )}
                />
              </Box>
            )}
          </Box>
          <Box ml={2}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={isUserValues}
                  onChange={handleValueChange}
                  inputProps={{ 'aria-label': 'Switch between default and user defined values' }}
                  inputRef={checkBoxRef}
                />
              }
              label={t('user defined values only')}
            />
          </Box>
          <DialogContent>
            <Box pt={2} height="100%" my={1} p={1}>
              {openEditor && (
                <Editor
                  value={jsonToYAML(valuesToShow)}
                  language="yaml"
                  height="400px"
                  options={{
                    selectOnLineNumbers: true,
                  }}
                  onChange={value => {
                    handleEditorChange(value);
                  }}
                  theme={themeName === 'dark' ? 'vs-dark' : 'light'}
                  onMount={editor => {
                    setIsUserValues(false);
                    setValuesToShow(Object.assign({}, release.chart.values, release.config));
                    if (!isUpdateRelease) {
                      editor.updateOptions({ readOnly: true });
                    }
                  }}
                />
              )}
            </Box>
          </DialogContent>
        </>
      )}
      <DialogActions
        style={{
          padding: 0,
          margin: '1rem 0.5rem',
        }}
      >
        <Button onClick={() => handleEditor(false)}>{t('Close')}</Button>
        {isUpdateRelease &&
          (upgradeLoading ? (
            <Button disabled={upgradeLoading}>
              {upgradeLoading ? t('Upgrading') : t('Upgrade')}
            </Button>
          ) : (
            <Button onClick={() => upgradeReleaseHandler()} disabled={upgradeLoading || isLoading}>
              {t('Upgrade')}
            </Button>
          ))}
      </DialogActions>
    </Dialog>
  );
}
