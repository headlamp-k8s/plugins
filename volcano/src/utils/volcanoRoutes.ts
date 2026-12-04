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

export const volcanoRouteNames = {
  overview: 'volcano-overview',
  jobsList: 'volcano-jobs-list',
  jobDetail: 'volcano-job-detail',
  jobTemplatesList: 'volcano-jobtemplates-list',
  jobTemplateDetail: 'volcano-jobtemplate-detail',
  jobFlowsList: 'volcano-jobflows-list',
  jobFlowDetail: 'volcano-jobflow-detail',
  queuesList: 'volcano-queues-list',
  queueDetail: 'volcano-queue-detail',
  namespaceQueuesList: 'volcano-namespacequeues-list',
  namespaceQueueDetail: 'volcano-namespacequeue-detail',
  podGroupsList: 'volcano-podgroups-list',
  podGroupDetail: 'volcano-podgroup-detail',
} as const;

export const volcanoRoutePaths = {
  overview: '/volcano',
  jobsList: '/volcano/jobs',
  jobDetail: '/volcano/jobs/:namespace/:name',
  jobTemplatesList: '/volcano/jobtemplates',
  jobTemplateDetail: '/volcano/jobtemplates/:namespace/:name',
  jobFlowsList: '/volcano/jobflows',
  jobFlowDetail: '/volcano/jobflows/:namespace/:name',
  queuesList: '/volcano/queues',
  queueDetail: '/volcano/queues/:name',
  namespaceQueuesList: '/volcano/namespacequeues',
  namespaceQueueDetail: '/volcano/namespacequeues/:namespace/:name',
  podGroupsList: '/volcano/podgroups',
  podGroupDetail: '/volcano/podgroups/:namespace/:name',
} as const;
