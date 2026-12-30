/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import React from 'react';
import type { KService } from '../../../../../resources/knative';

/** The parts of a Knative Service the form reads. A save response has them too. */
export type ServiceSnapshot = Pick<KService, 'metadata' | 'spec'>;

/**
 * Holds the unsaved edits of an autoscaling form. Only the fields the user edited are stored, so
 * every other field shows what the cluster has now and is left out when saving.
 *
 * @param kservice - The Knative Service, updated by the page when the cluster changes.
 * @param readFields - Reads the form's fields, as text, from the Service.
 * @param isEditMode - Whether the page is in Edit Mode. Leaving it drops the unsaved edits.
 * @param saving - Whether a save is currently in progress.
 * @returns The newest Service, the values to show, the changes to save, and the form's actions.
 */
export function useAutoscalingForm<T extends Record<string, string>>(
  kservice: KService,
  readFields: (service: ServiceSnapshot) => T,
  isEditMode: boolean,
  saving: boolean
) {
  const [edits, setEdits] = React.useState<Partial<T>>({});
  const [saved, setSaved] = React.useState<ServiceSnapshot | null>(null);

  // A save response can arrive before the page's own update. Use it until the page catches up, so
  // the old values don't come back for a moment.
  const latest: ServiceSnapshot =
    saved && (kservice.metadata.generation ?? 0) < (saved.metadata.generation ?? 0)
      ? saved
      : kservice;
  const current = readFields(latest);

  /** Drops the fields whose value is the same as in the other set of values. */
  function without(fields: Partial<T>, other: Partial<T>): Partial<T> {
    return Object.fromEntries(
      Object.entries(fields).filter(([field, value]) => value !== other[field])
    ) as Partial<T>;
  }

  const changes = without(edits, current);

  React.useEffect(() => {
    if (!isEditMode) {
      setEdits({});
    }
  }, [isEditMode]);

  return {
    latest,
    values: { ...current, ...edits } as T,
    changes,
    hasChanges: Object.keys(changes).length > 0,
    /** Keeps all edits while a save is in progress. */
    setField: <K extends keyof T>(field: K, value: T[K]) =>
      setEdits(prev => {
        const next = { ...prev, [field]: value };
        return saving ? next : without(next, current);
      }),
    /** Drops all unsaved edits. */
    resetEdits: () => setEdits({}),
    /** Drops the edits that were saved, but keeps anything typed while saving. */
    markSaved: (savedChanges: Partial<T>, response?: ServiceSnapshot) => {
      setSaved(response ?? null);
      setEdits(prev => without(prev, savedChanges));
    },
  };
}
