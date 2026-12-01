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

import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { IssuerReference } from './common';

export interface OrderAuthorization {
  challenges: {
    type: string;
    token: string;
    url: string;
  }[];
  identifier: string;
  initialState?: string;
  url: string;
  wildcard: boolean;
}

export interface CertManagerOrder extends KubeObjectInterface {
  spec: {
    commonName?: string;
    dnsNames?: string[];
    issuerRef: IssuerReference;
    request: string;
    ipAddresses?: string[];
    duration?: string;
  };
  status: {
    authorizations?: OrderAuthorization[];
    state?: string;
    url?: string;
    finalizeURL?: string;
    certificate?: string;
    failureTime?: string;
    reason?: string;
  };
}

export class Order extends KubeObject<CertManagerOrder> {
  static kind = 'Order';
  static apiName = 'orders';
  static apiVersion = 'acme.cert-manager.io/v1';
  static isNamespaced = true;

  get status() {
    return this.jsonData.status;
  }

  get spec() {
    return this.jsonData.spec;
  }

  get state() {
    return this.status.state;
  }

  // Note: This workaround is needed to make the plugin compatible with older versions of Headlamp
  static get detailsRoute() {
    return '/cert-manager/orders/:namespace/:name';
  }
}
