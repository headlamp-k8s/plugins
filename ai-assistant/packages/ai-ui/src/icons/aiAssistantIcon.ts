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

/** Shared AI identity, usable offline without the Iconify registry. */
export const AI_ASSISTANT_ICON = {
  width: 24,
  height: 24,
  body: '<path d="m 4.21014,3.468339 c -1.099997,0 -2,0.9 -2,2 V 8.933183 A 2.7550719,2.3679955 0 0 1 3.876156,8.427324 2.7550719,2.3679955 0 0 1 4.21014,8.446854 V 5.468338 h 2.837891 a 2.8575985,4.2313299 0 0 1 0.908203,-2 z m -2,10.783203 v 9.216797 l 4,-4 h 1.511719 a 2.8575985,4.2313299 0 0 1 -0.755859,-2 H 5.409359 L 4.21014,18.669511 v -3.949219 a 2.7550719,2.3679955 0 0 1 -0.333984,0.03711 2.7550719,2.3679955 0 0 1 -1.666016,-0.50586 z" fill="currentColor"/><path d="m 18.803694,14.980227 -1.350617,2.632322 -2.937051,1.19651 2.937051,1.206083 1.350617,2.622749 1.339895,-2.622749 2.947771,-1.206083 -2.947771,-1.19651" fill="currentColor"/><path d="m 11.599895,1.365013 -3.475594,6.828053 -7.646306,3.103662 7.646306,3.103657 3.475594,6.828055 3.475593,-6.828055 7.646308,-3.103657 -7.646308,-3.103662" fill="currentColor"/><path d="m 18.685381,0.323467 -1.350617,2.622751 -2.937051,1.206081 2.937051,1.196512 1.350617,2.632321 1.339895,-2.632321 2.947771,-1.196512 -2.947771,-1.206081" fill="currentColor"/>',
};

/** Registry name for host APIs that only accept string icon identifiers. */
export const AI_ASSISTANT_ICON_NAME = 'ai-assistant:logo';
