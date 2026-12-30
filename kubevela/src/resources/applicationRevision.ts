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

import { KubeObject } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import {
  getCompressionType,
  getKubeVelaVersion,
  getPublishVersion,
  getRevisionNumber,
  KubeVelaApplicationRevision,
} from './revisionChanges';

/**
 * A KubeVela ApplicationRevision (`core.oam.dev/v1beta1`): a snapshot of an
 * Application and the definitions it used, written each time the
 * Application changes.
 *
 * @see https://kubevela.io/docs/end-user/version-control
 */
export class ApplicationRevision extends KubeObject<KubeVelaApplicationRevision> {
  static kind = 'ApplicationRevision';
  static apiName = 'applicationrevisions';
  static apiVersion = 'core.oam.dev/v1beta1';
  static isNamespaced = true;

  /** Name of the plugin route that shows one ApplicationRevision. */
  static get detailsRoute() {
    return 'kubevela-applicationrevision';
  }

  /** The revision spec as stored, which may still be compressed. */
  get spec(): NonNullable<KubeVelaApplicationRevision['spec']> {
    return this.jsonData.spec ?? {};
  }

  /** The revision status, or an empty object when it is missing. */
  get status(): NonNullable<KubeVelaApplicationRevision['status']> {
    return this.jsonData.status ?? {};
  }

  /**
   * The revision number taken from the `-v<N>` name suffix, or 0 if the name
   * has none.
   */
  get revision(): number {
    return getRevisionNumber(this.jsonData);
  }

  /** The `app.oam.dev/publishVersion` annotation, or an empty string. */
  get publishVersion(): string {
    return getPublishVersion(this.jsonData);
  }

  /**
   * The KubeVela version that wrote this revision, from the
   * `oam.dev/kubevela-version` annotation, or an empty string.
   */
  get kubevelaVersion(): string {
    return getKubeVelaVersion(this.jsonData);
  }

  /**
   * The compression of the stored spec ("zstd" or "gzip"), or an empty string
   * when the spec is stored as plain JSON.
   */
  get compressionType(): string {
    return getCompressionType(this.jsonData);
  }
}
