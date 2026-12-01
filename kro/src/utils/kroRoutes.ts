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

/** Route paths registered by the plugin (cluster-scoped RGDs use :name only). */
export const kroRoutePaths = {
  resourceGraphDefinitionsList: '/kro/resourcegraphdefinitions',
  resourceGraphDefinitionDetail: '/kro/resourcegraphdefinitions/:name',
  instanceDetail: '/kro/resourcegraphdefinitions/:rgdName/instances/:namespace/:name',
  clusterInstanceDetail: '/kro/resourcegraphdefinitions/:rgdName/instances/:name',
} as const;

/** Route names matching {@link kroRoutePaths}, used for Link targets. */
export const kroRouteNames = {
  resourceGraphDefinitionsList: 'kro-resourcegraphdefinitions-list',
  resourceGraphDefinitionDetail: 'kro-resourcegraphdefinition-detail',
  instanceDetail: 'kro-instance-detail',
  clusterInstanceDetail: 'kro-cluster-instance-detail',
} as const;
