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

// Method to derive Plural name for a k8s kind.
// Copied from https://github.com/kubernetes/gengo/blob/master/namer/plural_namer.go (converted from go to typescript).
//
// This method is required because the kustomization inventory provides only the singular name of the entry,
// whereas the k8s REST API expects a plural name.

import { indexOf } from 'lodash';

const consonants = 'bcdfghjklmnpqrstvwxyz';

// Name returns the plural form of the type's name.
export function PluralName(kind: string): string {
  const singular = kind?.toLowerCase();
  const lastChar = singular?.substring(singular.length - 1, singular.length);
  const beforeLastChar = singular?.substring(singular.length - 2, singular.length - 1);

  switch (lastChar) {
    case 's':
    case 'x':
    case 'z': {
      return singular + 'es';
    }
    case 'y':
      if (isConsonant(beforeLastChar)) {
        return iesPlural(singular);
      } else {
        return sPlural(singular);
      }
    case 'h':
      if (beforeLastChar === 'c' || beforeLastChar === 's') {
        return esPlural(singular);
      } else {
        return sPlural(singular);
      }
    case 'e':
      if (beforeLastChar === 'f') {
        return vesPlural(singular.substring(0, singular.length - 1));
      } else {
        return sPlural(singular);
      }
    case 'f':
      return vesPlural(singular);
    default:
      return sPlural(singular);
  }
}

function esPlural(singular: string): string {
  return singular + 'es';
}
function iesPlural(singular: string): string {
  return singular.substring(0, singular.length - 1) + 'ies';
}

function sPlural(singular: string) {
  return singular + 's';
}

function vesPlural(singular: string): string {
  return singular.substring(0, singular.length - 1) + 'ves';
}

function isConsonant(rune: string): boolean {
  return indexOf(consonants, rune) >= 0;
}
