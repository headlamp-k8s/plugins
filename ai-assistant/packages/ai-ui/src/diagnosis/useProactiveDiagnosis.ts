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

import { useCallback, useEffect, useState } from 'react';
import { DiagnosisResult, proactiveDiagnosisManager } from './ProactiveDiagnosisManager';

/** Reactive proactive-diagnosis state exposed to UI consumers. */
export interface UseProactiveDiagnosisResult {
  /** Cached diagnosis results ordered by the manager. */
  diagnoses: DiagnosisResult[];
  /** Whether a diagnosis cycle or single-event diagnosis is active. */
  isCycleRunning: boolean;
  /** Whether new background items are paused. An active item may still finish. */
  isPaused: boolean;
  /** Event UID that the UI should scroll into view. */
  scrollToEventUid: string | null;
  /** Clears the pending scroll target in both React and manager state. */
  clearScrollTarget: () => void;
}

/**
 * Subscribes to proactive diagnosis state and exposes diagnosis results plus scroll controls.
 *
 * @returns Current manager snapshots and a scroll-target clearing callback.
 */
export function useProactiveDiagnosis(): UseProactiveDiagnosisResult {
  const [diagnoses, setDiagnoses] = useState<DiagnosisResult[]>(
    proactiveDiagnosisManager.getAllDiagnoses()
  );
  const [isCycleRunning, setIsCycleRunning] = useState(proactiveDiagnosisManager.isRunning());
  const [isPaused, setIsPaused] = useState(proactiveDiagnosisManager.isPaused());
  const [scrollToEventUid, setScrollToEventUid] = useState<string | null>(
    proactiveDiagnosisManager.getScrollToEventUid()
  );

  useEffect(() => {
    const handleUpdate = () => {
      setDiagnoses(proactiveDiagnosisManager.getAllDiagnoses());
    };

    const handleCycleStart = () => setIsCycleRunning(true);
    const handleCycleEnd = () => {
      setIsCycleRunning(false);
      handleUpdate();
    };
    const handleCacheCleared = () => handleUpdate();
    const handleScrollTo = (uid: string) => setScrollToEventUid(uid);
    const handlePause = (paused: boolean) => setIsPaused(paused);

    proactiveDiagnosisManager.on('diagnosis-update', handleUpdate);
    proactiveDiagnosisManager.on('cycle-start', handleCycleStart);
    proactiveDiagnosisManager.on('cycle-end', handleCycleEnd);
    proactiveDiagnosisManager.on('cache-cleared', handleCacheCleared);
    proactiveDiagnosisManager.on('scroll-to-event', handleScrollTo);
    proactiveDiagnosisManager.on('pause-change', handlePause);
    proactiveDiagnosisManager.on('diagnosis-removed', handleUpdate);

    // Close the render-to-subscribe gap by refreshing snapshots after listeners exist.
    handleUpdate();
    setIsCycleRunning(proactiveDiagnosisManager.isRunning());
    setIsPaused(proactiveDiagnosisManager.isPaused());
    setScrollToEventUid(proactiveDiagnosisManager.getScrollToEventUid());

    return () => {
      proactiveDiagnosisManager.removeListener('diagnosis-update', handleUpdate);
      proactiveDiagnosisManager.removeListener('cycle-start', handleCycleStart);
      proactiveDiagnosisManager.removeListener('cycle-end', handleCycleEnd);
      proactiveDiagnosisManager.removeListener('cache-cleared', handleCacheCleared);
      proactiveDiagnosisManager.removeListener('scroll-to-event', handleScrollTo);
      proactiveDiagnosisManager.removeListener('pause-change', handlePause);
      proactiveDiagnosisManager.removeListener('diagnosis-removed', handleUpdate);
    };
  }, []);

  const clearScrollTarget = useCallback(() => {
    setScrollToEventUid(null);
    proactiveDiagnosisManager.clearScrollToEventUid();
  }, []);

  return {
    diagnoses,
    isCycleRunning,
    isPaused,
    scrollToEventUid,
    clearScrollTarget,
  };
}
