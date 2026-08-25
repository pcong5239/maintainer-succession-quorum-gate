import { rpcClient } from './client';
import type {
  CouncilView,
  RoleView,
  AssessmentRecordView,
  AssessmentHistoryView,
  BallotView,
  BallotVoteView,
  ReleaseIntentView,
  RoleAuthorityView,
  CapsView,
  FullCouncilState,
} from '../../types/contract';
import { DEFAULT_PAGE_SIZE } from '../../constants/network';

export class GovernanceRepository {
  // 1. get_council
  public async getCouncil(): Promise<CouncilView> {
    return await rpcClient.readContract<CouncilView>('get_council');
  }

  // 2. get_role
  public async getRole(roleId: number): Promise<RoleView> {
    return await rpcClient.readContract<RoleView>('get_role', [roleId]);
  }

  // 3. get_roles
  public async getRoles(
    offset: number = 0,
    limit: number = DEFAULT_PAGE_SIZE
  ): Promise<RoleView[]> {
    return await rpcClient.readContract<RoleView[]>('get_roles', [offset, limit]);
  }

  // 4. get_roles_count
  public async getRolesCount(): Promise<number> {
    const count = await rpcClient.readContract<number | bigint>('get_roles_count');
    return Number(count);
  }

  // 5. get_voters
  public async getVoters(
    offset: number = 0,
    limit: number = DEFAULT_PAGE_SIZE
  ): Promise<string[]> {
    return await rpcClient.readContract<string[]>('get_voters', [offset, limit]);
  }

  // 6. get_voters_count
  public async getVotersCount(): Promise<number> {
    const count = await rpcClient.readContract<number | bigint>('get_voters_count');
    return Number(count);
  }

  // 7. get_current_assessment
  public async getCurrentAssessment(roleId: number): Promise<AssessmentRecordView | null> {
    try {
      const res = await rpcClient.readContract<AssessmentRecordView>('get_current_assessment', [roleId]);
      return res && res.role_id ? res : null;
    } catch {
      return null;
    }
  }

  // 8. get_assessment_history
  public async getAssessmentHistory(
    roleId: number,
    offset: number = 0,
    limit: number = DEFAULT_PAGE_SIZE
  ): Promise<AssessmentHistoryView[]> {
    try {
      return await rpcClient.readContract<AssessmentHistoryView[]>('get_assessment_history', [
        roleId,
        offset,
        limit,
      ]);
    } catch {
      return [];
    }
  }

  // 9. get_current_ballot
  public async getCurrentBallot(roleId: number): Promise<BallotView | null> {
    try {
      const res = await rpcClient.readContract<BallotView>('get_current_ballot', [roleId]);
      return res && res.role_id ? res : null;
    } catch {
      return null;
    }
  }

  // 10. get_ballot_votes
  public async getBallotVotes(roleId: number): Promise<BallotVoteView[]> {
    try {
      return await rpcClient.readContract<BallotVoteView[]>('get_ballot_votes', [roleId]);
    } catch {
      return [];
    }
  }

  // 11. get_release_intent
  public async getReleaseIntent(digest: string): Promise<ReleaseIntentView> {
    return await rpcClient.readContract<ReleaseIntentView>('get_release_intent', [digest]);
  }

  // 12. get_release_intents
  public async getReleaseIntents(
    offset: number = 0,
    limit: number = DEFAULT_PAGE_SIZE
  ): Promise<ReleaseIntentView[]> {
    return await rpcClient.readContract<ReleaseIntentView[]>('get_release_intents', [offset, limit]);
  }

  // 13. get_release_intents_count
  public async getReleaseIntentsCount(): Promise<number> {
    const count = await rpcClient.readContract<number | bigint>('get_release_intents_count');
    return Number(count);
  }

  // 14. get_nonce_used
  public async getNonceUsed(admin: string, clientNonce: string): Promise<boolean> {
    return await rpcClient.readContract<boolean>('get_nonce_used', [admin, clientNonce]);
  }

  // 15. get_role_authority
  public async getRoleAuthority(roleId: number): Promise<RoleAuthorityView> {
    return await rpcClient.readContract<RoleAuthorityView>('get_role_authority', [roleId]);
  }

  // 16. get_upgraders
  public async getUpgraders(): Promise<string[]> {
    return await rpcClient.readContract<string[]>('get_upgraders');
  }

  // 17. get_code_hash
  public async getCodeHash(): Promise<string> {
    return await rpcClient.readContract<string>('get_code_hash');
  }

  // 18. get_caps
  public async getCaps(): Promise<CapsView> {
    return await rpcClient.readContract<CapsView>('get_caps');
  }

  // Aggregated Pagination Helpers using only contract views
  public async getAllRoles(): Promise<RoleView[]> {
    const count = await this.getRolesCount();
    if (count === 0) return [];
    const roles: RoleView[] = [];
    let offset = 0;
    while (offset < count) {
      const page = await this.getRoles(offset, 20);
      if (!page || page.length === 0) break;
      roles.push(...page);
      offset += page.length;
    }
    return roles;
  }

  public async getAllVoters(): Promise<string[]> {
    const count = await this.getVotersCount();
    if (count === 0) return [];
    const voters: string[] = [];
    let offset = 0;
    while (offset < count) {
      const page = await this.getVoters(offset, 20);
      if (!page || page.length === 0) break;
      voters.push(...page.map((v) => v.toLowerCase()));
      offset += page.length;
    }
    return voters;
  }

  public async getAllReleaseIntents(): Promise<ReleaseIntentView[]> {
    const count = await this.getReleaseIntentsCount();
    if (count === 0) return [];
    const intents: ReleaseIntentView[] = [];
    let offset = 0;
    while (offset < count) {
      const page = await this.getReleaseIntents(offset, 20);
      if (!page || page.length === 0) break;
      intents.push(...page);
      offset += page.length;
    }
    return intents;
  }

  public async fetchFullGovernanceState(): Promise<FullCouncilState> {
    try {
      const [council, roles, voters, caps, codeHash] = await Promise.all([
        this.getCouncil(),
        this.getAllRoles(),
        this.getAllVoters(),
        this.getCaps(),
        this.getCodeHash().catch(() => ''),
      ]);

      let activeBallot: BallotView | null = null;
      if (council?.has_active_ballot && council.active_ballot_role_id) {
        activeBallot = await this.getCurrentBallot(council.active_ballot_role_id);
      }

      const latestAssessments: Record<number, AssessmentRecordView> = {};
      await Promise.all(
        roles.map(async (r) => {
          const rec = await this.getCurrentAssessment(r.role_id);
          if (rec) {
            latestAssessments[r.role_id] = rec;
          }
        })
      );

      const releaseIntents = await this.getAllReleaseIntents().catch(() => []);

      return {
        council,
        roles,
        voters,
        activeBallot,
        latestAssessments,
        releaseIntents,
        caps,
        codeHash,
        loading: false,
        error: null,
        lastUpdated: Date.now(),
      };
    } catch (err: any) {
      return {
        council: null,
        roles: [],
        voters: [],
        activeBallot: null,
        latestAssessments: {},
        releaseIntents: [],
        caps: null,
        codeHash: '',
        loading: false,
        error: err?.message || 'Failed to load council state from Studionet.',
        lastUpdated: Date.now(),
      };
    }
  }
}

export const repository = new GovernanceRepository();
