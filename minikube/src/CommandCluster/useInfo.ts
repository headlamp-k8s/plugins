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

import { runCommand } from '@kinvolk/headlamp-plugin/lib';
import React from 'react';

const DEBUG = false;

export interface DriverInfo {
  diskFree: string;
  dockerRunning: boolean;
  hyperVRunning: boolean;
  hyperVEnabled: boolean;
  ram: string;
  freeRam: string;
  /**
   * from minikube profiles list --output=json
   */
  minikubeProfiles: {
    invalid: Array<{ Name: string; Status: string; Config: any }>;
    valid: Array<{ Name: string; Status: string; Config: any }>;
  };
}

declare const pluginRunCommand: typeof runCommand;
declare const pluginPath: string;
const packagePath =
  typeof pluginPath !== 'undefined'
    ? pluginPath.startsWith('plugins/') || pluginPath.startsWith('plugins\\')
      ? pluginPath.substring(8)
      : pluginPath.startsWith('user-plugins/') || pluginPath.startsWith('user-plugins\\')
      ? pluginPath.substring(13)
      : pluginPath.startsWith('static-plugins/') || pluginPath.startsWith('static-plugins\\')
      ? pluginPath.substring(15)
      : pluginPath
    : '';

/**
 * @returns {diskFree: '339.65', dockerRunning: false, hyperVRunning: true, hyperVEnabled: true, ram: '24.00'}
 */
export function useInfo(): DriverInfo | null {
  const [info, setInfo] = React.useState<DriverInfo | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    let stdoutData = '';
    const scriptjs = pluginRunCommand(
      //@ts-ignore
      'scriptjs',
      [`${packagePath}/manage-minikube.js`, '-headless', 'info'],
      {}
    );

    const handleStdout = (data: { toString: () => string }) => {
      if (DEBUG) {
        console.log('useInfo on data:', data.toString());
      }
      stdoutData += data.toString();
    };

    const handleStderr = (data: { toString: () => string }) => {
      console.error('Error from minikube info script:', data.toString());
      console.error('Error fetching minikube info:', data.toString());
    };

    const handleExit = (code: number | null) => {
      if (cancelled) {
        return;
      }

      if (code === 0) {
        try {
          if (DEBUG) {
            console.log('useInfo, on exit stdoutData:', stdoutData);
          }

          setInfo(JSON.parse(stdoutData));
        } catch (e) {
          console.error('Failed to parse minikube info JSON:', e, stdoutData);
          setInfo(null);
        }
      } else {
        console.error('Failed to fetch minikube info, exit code:', code, stdoutData);
        setInfo(null);
      }
    };

    scriptjs.stdout.on('data', handleStdout);
    scriptjs.stderr.on('data', handleStderr);
    scriptjs.on('exit', handleExit);

    return () => {
      cancelled = true;
      (
        scriptjs.stdout as { off?: (event: string, listener: (...args: any[]) => void) => void }
      )?.off?.('data', handleStdout);
      (
        scriptjs.stderr as { off?: (event: string, listener: (...args: any[]) => void) => void }
      )?.off?.('data', handleStderr);
      (scriptjs as { off?: (event: string, listener: (...args: any[]) => void) => void })?.off?.(
        'exit',
        handleExit
      );
    };
  }, []);

  return info;
}
