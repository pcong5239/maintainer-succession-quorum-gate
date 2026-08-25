export type CouncilState = 'DRAFT' | 'ACTIVE' | 'CLOSED';

export type RoleAuthorityState =
  | 'INCUMBENT'
  | 'ASSESSING'
  | 'CONTINUITY'
  | 'SUCCESSION_OPEN'
  | 'HOLD'
  | 'SUCCESSOR_ACTIVE';

export type BallotStatus =
  | 'NONE'
  | 'ACTIVE'
  | 'QUORUM_REACHED'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'REJECTED'
  | 'EXPIRED';

export type ReleaseIntentStatus = 'DRAFT' | 'COLLECTING' | 'APPROVED' | 'EXPIRED';

export type AssessmentOutcome =
  | 'CONTINUITY_PRESENT'
  | 'VACANCY_THRESHOLD_MET'
  | 'CONTESTED_EVIDENCE'
  | 'POLICY_NOT_SATISFIED'
  | 'UNRESOLVED';

export interface CouncilView {
  initialized: boolean;
  admin: string;
  owner: string;
  repo: string;
  npm_package: string;
  policy_commit: string;
  policy_path: string;
  digest: string;
  quorum: number;
  state: CouncilState;
  created_at: string;
  frozen_at: string;
  roles_count: number;
  voters_count: number;
  has_active_ballot: boolean;
  active_ballot_role_id: number;
}

export interface RoleView {
  role_id: number;
  incumbent_wallet: string;
  github_username: string;
  backup_wallets: string[];
  active_authority_wallet: string;
  authority_state: RoleAuthorityState;
  role_epoch: number;
  acknowledged: boolean;
  contested: boolean;
  contest_reason: string;
  acknowledged_at: string;
}

export interface AssessmentRecordView {
  role_id: number;
  epoch: number;
  attempt: number;
  assessed_at: string;
  window_start: string;
  window_end: string;
  github_policy_status: string;
  policy_semantics_status: string;
  policy_absence_days: number;
  qualifying_actions: string[];
  github_activity_status: string;
  npm_status: string;
  notice_status: string;
  qualifying_activity_ids: string[];
  qualifying_activity_timestamps: string[];
  qualifying_activity_count: number;
  outcome: AssessmentOutcome;
  reason: string;
  fingerprint: string;
}

export interface AssessmentHistoryView {
  role_id: number;
  epoch: number;
  attempt: number;
  assessed_at: string;
  outcome: AssessmentOutcome;
  reason: string;
  fingerprint: string;
}

export interface BallotView {
  role_id: number;
  role_epoch: number;
  candidate_wallet: string;
  backup_index: number;
  started_at: string;
  deadline_timestamp: number;
  deadline: string;
  yes_votes: number;
  no_votes: number;
  abstain_votes: number;
  total_votes: number;
  quorum_threshold: number;
  status: BallotStatus;
  resolved_at: string;
}

export interface BallotVoteView {
  voter: string;
  choice: 'YES' | 'NO' | 'ABSTAIN' | string;
}

export interface ReleaseIntentView {
  digest: string;
  creator: string;
  description: string;
  created_at: string;
  status: ReleaseIntentStatus;
  required_role_count: number;
  approved_role_count: number;
  role_epoch_snapshot: string;
}

export interface RoleAuthorityView {
  role_id: number;
  role_epoch: number;
  active_authority_wallet: string;
  authority_state: RoleAuthorityState;
  is_release_authorized: boolean;
}

export interface CapsView {
  max_roles: number;
  max_backups_per_role: number;
  max_voters: number;
  absence_window_seconds: number;
  ballot_duration_seconds: number;
  policy_version: number;
}

export interface FullCouncilState {
  council: CouncilView | null;
  roles: RoleView[];
  voters: string[];
  activeBallot: BallotView | null;
  latestAssessments: Record<number, AssessmentRecordView>;
  releaseIntents: ReleaseIntentView[];
  caps: CapsView | null;
  codeHash: string;
  loading: boolean;
  error: string | null;
  lastUpdated: number;
}

export type WriteLifecycleStage =
  | 'IDLE'
  | 'VALIDATING'
  | 'AWAITING_SIGNATURE'
  | 'SUBMITTED'
  | 'CONSENSUS_PENDING'
  | 'FINALIZED'
  | 'VERIFYING_EXECUTION'
  | 'AUTHORITATIVE_READBACK'
  | 'VERIFIED_SUCCESS'
  | 'RECOVERABLE_FAILURE';

export interface PendingWriteOperation {
  id: string;
  method: string;
  args: unknown[];
  normalizedArgsSummary: string;
  actor: string;
  chainId: number;
  contractAddress: string;
  hash?: string;
  timestamp: number;
  stage: WriteLifecycleStage;
  error?: string;
  receipt?: {
    status?: string;
    result?: string;
    executionResult?: string;
  };
}

export interface WriteResult {
  hash: string;
  stage: WriteLifecycleStage;
  readbackSuccess: boolean;
  message?: string;
}
