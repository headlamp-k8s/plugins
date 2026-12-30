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

/**
 * @vitest-environment jsdom
 */
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RulesAttentionSection from './RulesAttentionSection';

describe('RulesAttentionSection', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders empty cluster message when totalRules is 0', () => {
    render(
      <RulesAttentionSection totalRules={0} rulesNeedingAttention={[]} onRuleClick={vi.fn()} />
    );

    expect(screen.getByText('No Node Readiness Rules in Cluster')).toBeInTheDocument();
  });

  it('renders All Rules Healthy message when attention list is empty', () => {
    render(
      <RulesAttentionSection totalRules={4} rulesNeedingAttention={[]} onRuleClick={vi.fn()} />
    );

    expect(screen.getByText('All Rules Healthy')).toBeInTheDocument();
  });

  it('renders attention rule cards with failure, taint, and pending sync details', () => {
    const onRuleClickMock = vi.fn();
    const mockAttentionRules = [
      {
        metadata: { name: 'failed-rule' },
        status: { failedNodes: [{ nodeName: 'node-1', reason: 'Timeout' }] },
      },
      {
        metadata: { name: 'tainted-rule' },
        spec: { dryRun: false },
        status: { nodeEvaluations: [{ nodeName: 'node-2', taintStatus: 'Present' }] },
      },
      {
        metadata: { name: 'dryrun-pending-sync-rule', generation: 2 },
        spec: { dryRun: true },
        status: { observedGeneration: 1 },
      },
    ];

    render(
      <RulesAttentionSection
        totalRules={5}
        rulesNeedingAttention={mockAttentionRules}
        onRuleClick={onRuleClickMock}
      />
    );

    expect(screen.getByText('failed-rule')).toBeInTheDocument();
    expect(screen.getByText('1 node evaluation error')).toBeInTheDocument();

    expect(screen.getByText('tainted-rule')).toBeInTheDocument();
    expect(screen.getByText('1 node with taint present')).toBeInTheDocument();

    expect(screen.getByText('dryrun-pending-sync-rule')).toBeInTheDocument();
    expect(screen.getByText('Dry Run')).toBeInTheDocument();
    expect(screen.getByText('Spec modified (pending sync)')).toBeInTheDocument();

    fireEvent.click(screen.getByText('failed-rule'));
    expect(onRuleClickMock).toHaveBeenCalledWith('failed-rule');

    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);
    fireEvent.keyDown(buttons[0], { key: 'Enter' });
    expect(onRuleClickMock).toHaveBeenCalledWith('failed-rule');
  });
  it('excludes failed nodes when calculating taintsPresent on attention cards', () => {
    const mockAttentionRules = [
      {
        metadata: { name: 'overlap-attention-rule' },
        spec: { dryRun: false },
        status: {
          failedNodes: [{ nodeName: 'node-1', reason: 'Error' }],
          nodeEvaluations: [{ nodeName: 'node-1', taintStatus: 'Present' }],
        },
      },
    ];

    render(
      <RulesAttentionSection
        totalRules={1}
        rulesNeedingAttention={mockAttentionRules}
        onRuleClick={vi.fn()}
      />
    );

    expect(screen.getByText('overlap-attention-rule')).toBeInTheDocument();
    expect(screen.getByText('1 node evaluation error')).toBeInTheDocument();
    expect(screen.queryByText(/taint present/i)).toBeNull();
  });

  it('renders multiple condition indicators simultaneously on a single attention card', () => {
    const mockAttentionRules = [
      {
        metadata: { name: 'multi-condition-rule', generation: 3 },
        spec: { dryRun: false },
        status: {
          observedGeneration: 2,
          failedNodes: [{ nodeName: 'node-error', reason: 'Crash' }],
          nodeEvaluations: [{ nodeName: 'node-tainted', taintStatus: 'Present' }],
        },
      },
    ];

    render(
      <RulesAttentionSection
        totalRules={1}
        rulesNeedingAttention={mockAttentionRules}
        onRuleClick={vi.fn()}
      />
    );

    expect(screen.getByText('multi-condition-rule')).toBeInTheDocument();
    expect(screen.getByText('1 node evaluation error')).toBeInTheDocument();
    expect(screen.getByText('1 node with taint present')).toBeInTheDocument();
    expect(screen.getByText('Spec modified (pending sync)')).toBeInTheDocument();
  });

  it('caps rendered attention cards at MAX_VISIBLE_ATTENTION_CARDS (24)', () => {
    const mockAttentionRules = Array.from({ length: 30 }, (_, index) => ({
      metadata: { name: `attention-rule-${String(index).padStart(2, '0')}` },
      spec: { dryRun: false },
      status: { failedNodes: [{ nodeName: 'node-1', reason: 'Timeout' }] },
    }));

    render(
      <RulesAttentionSection
        totalRules={30}
        rulesNeedingAttention={mockAttentionRules}
        onRuleClick={vi.fn()}
      />
    );

    expect(screen.getByText('attention-rule-00')).toBeInTheDocument();
    expect(screen.getByText('attention-rule-23')).toBeInTheDocument();
    expect(screen.queryByText('attention-rule-24')).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'Showing top 24 of 30 rules requiring attention. Open All Rules to inspect the complete list.'
      )
    ).toBeInTheDocument();
  });
});
