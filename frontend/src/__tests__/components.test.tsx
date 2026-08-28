import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { WalletProvider } from '../services/wallet/WalletContext';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { SetupWorkbench } from '../components/SetupWorkbench';
import { AssessmentWorkbench } from '../components/AssessmentWorkbench';
import { BallotWorkbench } from '../components/BallotWorkbench';
import { SuccessionWorkbench } from '../components/SuccessionWorkbench';
import { ReleaseGateWorkbench } from '../components/ReleaseGateWorkbench';
import { AuditWorkbench } from '../components/AuditWorkbench';
import type { FullCouncilState } from '../types/contract';

const mockCouncilState: FullCouncilState = {
  council: {
    initialized: true,
    admin: '0x1111111111111111111111111111111111111111',
    owner: 'test-org',
    repo: 'test-repo',
    npm_package: 'test-pkg',
    policy_commit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    policy_path: 'GOVERNANCE.md',
    digest: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    quorum: 3,
    state: 'ACTIVE',
    created_at: '2026-08-25T12:00:00Z',
    frozen_at: '2026-08-25T12:00:00Z',
    roles_count: 2,
    voters_count: 3,
    has_active_ballot: true,
    active_ballot_role_id: 1,
  },
  roles: [
    {
      role_id: 1,
      incumbent_wallet: '0x2222222222222222222222222222222222222222',
      active_authority_wallet: '0x2222222222222222222222222222222222222222',
      github_username: 'alice',
      backup_wallets: ['0x3333333333333333333333333333333333333333'],
      authority_state: 'SUCCESSION_OPEN',
      role_epoch: 1,
      contested: false,
      contest_reason: '',
      acknowledged: true,
      acknowledged_at: '2026-08-25T12:00:00Z',
    },
    {
      role_id: 2,
      incumbent_wallet: '0x4444444444444444444444444444444444444444',
      active_authority_wallet: '0x4444444444444444444444444444444444444444',
      github_username: 'bob',
      backup_wallets: ['0x5555555555555555555555555555555555555555'],
      authority_state: 'INCUMBENT',
      role_epoch: 1,
      contested: false,
      contest_reason: '',
      acknowledged: false,
      acknowledged_at: '',
    },
  ],
  voters: [
    '0x5555555555555555555555555555555555555555',
    '0x6666666666666666666666666666666666666666',
    '0x7777777777777777777777777777777777777777',
  ],
  activeBallot: {
    role_id: 1,
    role_epoch: 1,
    candidate_wallet: '0x3333333333333333333333333333333333333333',
    backup_index: 0,
    started_at: '2026-08-25T12:05:00Z',
    deadline_timestamp: 1787659500,
    deadline: '2026-09-01T12:05:00Z',
    yes_votes: 3,
    no_votes: 0,
    abstain_votes: 0,
    total_votes: 3,
    quorum_threshold: 3,
    status: 'ACTIVE',
    resolved_at: '',
  },
  latestAssessments: {
    1: {
      role_id: 1,
      epoch: 1,
      attempt: 1,
      outcome: 'VACANCY_THRESHOLD_MET',
      github_activity_status: 'ZERO_ACTIVITY',
      github_policy_status: 'SUFFICIENT',
      policy_semantics_status: 'VALID',
      policy_absence_days: 90,
      qualifying_actions: ['MERGED_PR', 'RELEASE', 'GOVERNANCE_COMMIT', 'NPM_RELEASE'],
      npm_status: 'NO_CONFLICT',
      notice_status: 'PRESENT',
      window_start: '2026-05-27T12:00:00Z',
      window_end: '2026-08-25T12:00:00Z',
      qualifying_activity_count: 0,
      qualifying_activity_ids: [],
      qualifying_activity_timestamps: [],
      reason: 'Public-evidence threshold met: zero qualifying activity across complete 90-day window.',
      fingerprint: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
      assessed_at: '2026-08-25T12:05:00Z',
    },
  },
  releaseIntents: [
    {
      digest: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
      creator: '0x2222222222222222222222222222222222222222',
      description: 'Release v1.0.0',
      created_at: '2026-08-25T12:00:00Z',
      status: 'APPROVED',
      required_role_count: 2,
      approved_role_count: 2,
      role_epoch_snapshot: '{"1": 1, "2": 1}',
    },
  ],
  caps: {
    max_roles: 5,
    max_backups_per_role: 3,
    max_voters: 12,
    absence_window_seconds: 7776000,
    ballot_duration_seconds: 604800,
    policy_version: 1,
  },
  codeHash: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
  loading: false,
  error: null,
  lastUpdated: Date.now(),
};

describe('Workbench Components Rendering', () => {
  it('renders Header with navigation items and Connect Wallet button', () => {
    render(
      <WalletProvider>
        <Header activeTab="setup" onTabChange={vi.fn()} rpcCount={5} />
      </WalletProvider>
    );

    expect(screen.getByText('Maintainer Succession Quorum Gate')).toBeInTheDocument();
    expect(screen.getByText('Setup & Roster')).toBeInTheDocument();
    expect(screen.getByText('Evidence Assessment')).toBeInTheDocument();
    expect(screen.getByText('Quorum Ballot')).toBeInTheDocument();
    expect(screen.getByText('Connect Wallet')).toBeInTheDocument();
  });

  it('renders Footer with Studionet details and explicit limitation disclaimer', () => {
    render(<Footer />);

    expect(screen.getByText(/GenLayer Studionet/i)).toBeInTheDocument();
    expect(screen.getByText(/public account activity is not legal proof/i)).toBeInTheDocument();
    expect(screen.getByText(/does not claim to execute off-chain credential transfers/i)).toBeInTheDocument();
  });

  it('renders Setup Workbench with frozen council details and maintainer roles', () => {
    render(
      <WalletProvider>
        <SetupWorkbench state={mockCouncilState} onRefresh={vi.fn()} />
      </WalletProvider>
    );

    expect(screen.getByText('test-org/test-repo')).toBeInTheDocument();
    expect(screen.getByText(/Role #1: alice/i)).toBeInTheDocument();
    expect(screen.getByText(/Role #2: bob/i)).toBeInTheDocument();
  });

  it('disables setup writes when authoritative council state is unavailable', () => {
    const unavailableState: FullCouncilState = {
      ...mockCouncilState,
      council: null,
      roles: [],
      voters: [],
      error: 'Failed to fetch governance state from Studionet.',
    };

    render(
      <WalletProvider>
        <SetupWorkbench state={unavailableState} onRefresh={vi.fn()} />
      </WalletProvider>
    );

    expect(screen.getAllByText(/public council state is unavailable/i)).toHaveLength(1);
    expect(screen.getByText(/Setup actions are disabled/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create Council' })).not.toBeInTheDocument();
  });

  it('enforces 1–3 backup candidates validation on add_role', async () => {
    const draftCouncilState: FullCouncilState = {
      ...mockCouncilState,
      council: {
        ...mockCouncilState.council!,
        state: 'DRAFT',
        frozen_at: '',
      },
    };

    // Render with mock connected wallet
    render(
      <WalletProvider>
        <SetupWorkbench state={draftCouncilState} onRefresh={vi.fn()} />
      </WalletProvider>
    );

    const incumbentInput = screen.getByLabelText(/Incumbent Wallet Address/i);
    const githubInput = screen.getByLabelText(/GitHub Username/i);
    const backupsTextarea = screen.getByLabelText(/Ordered Backup Wallets/i);
    const submitBtn = screen.getByText(/Add Role #1/i);
    const form = submitBtn.closest('form')!;

    fireEvent.change(incumbentInput, { target: { value: '0x2222222222222222222222222222222222222222' } });
    fireEvent.change(githubInput, { target: { value: 'candidate' } });
    fireEvent.change(backupsTextarea, { target: { value: '' } });

    // Submit form with zero backups
    await act(async () => {
      fireEvent.submit(form);
    });

    // Validates backup requirement
    expect(screen.getByText(/Role requires at least 1 backup candidate wallet/i)).toBeInTheDocument();
  });

  it('renders Assessment Workbench showing public evidence breakdown and outcome', () => {
    render(
      <WalletProvider>
        <AssessmentWorkbench state={mockCouncilState} onRefresh={vi.fn()} />
      </WalletProvider>
    );

    expect(screen.getByText(/Public Continuity Evidence/i)).toBeInTheDocument();
    expect(screen.getAllByText('VACANCY_THRESHOLD_MET').length).toBeGreaterThan(0);
    expect(screen.getByText(/SUFFICIENT/i)).toBeInTheDocument();
    expect(screen.getByText(/ZERO_ACTIVITY/i)).toBeInTheDocument();
    expect(screen.getByText(/Permissionless Vacancy Assessment/i)).toBeInTheDocument();
  });

  it('renders Ballot Workbench showing votes tally and quorum status', () => {
    render(
      <WalletProvider>
        <BallotWorkbench state={mockCouncilState} onRefresh={vi.fn()} />
      </WalletProvider>
    );

    expect(screen.getByText('Active Succession Ballot')).toBeInTheDocument();
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
  });

  it('renders Succession Workbench showing candidate activation controls', () => {
    render(
      <WalletProvider>
        <SuccessionWorkbench state={mockCouncilState} onRefresh={vi.fn()} />
      </WalletProvider>
    );

    expect(screen.getByText(/Succession Activation Status/i)).toBeInTheDocument();
    expect(screen.getByText(/Succession ballot has passed quorum/i)).toBeInTheDocument();
    expect(screen.getByText(/Option A: Accept Succession/i)).toBeInTheDocument();
  });

  it('renders Release Gate showing release intent and epoch invariant', () => {
    render(
      <WalletProvider>
        <ReleaseGateWorkbench state={mockCouncilState} onRefresh={vi.fn()} />
      </WalletProvider>
    );

    expect(screen.getByText('Release v1.0.0')).toBeInTheDocument();
    expect(screen.getByText('APPROVED')).toBeInTheDocument();
    expect(screen.getByText(/Epoch Invalidation Invariant/i)).toBeInTheDocument();
  });

  it('renders Audit Workbench showing caps and cross-epoch history', () => {
    render(<AuditWorkbench state={mockCouncilState} />);

    expect(screen.getByText('Cross-Epoch Assessment History')).toBeInTheDocument();
    expect(screen.getByText(/7776000s/i)).toBeInTheDocument();
    expect(screen.getByText('12 members')).toBeInTheDocument();
  });
});
