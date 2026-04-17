/**
 * Database types. In production these are generated from the live schema via
 *   supabase gen types typescript --local > apps/dashboard/lib/types/database.ts
 * For Phase 1 we ship a hand-written slice covering the tables the dashboard
 * currently reads. Phase 4 swaps this for the generated file.
 */

export type ScoreTier = 'clean' | 'flag' | 'alert' | 'critical';
export type SessionState = 'pending' | 'active' | 'inactive' | 'ended' | 'expired';
export type UserRole = 'admin' | 'reviewer' | 'interviewer';

export interface Database {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          plan: 'starter' | 'team' | 'enterprise';
          region: 'us' | 'eu';
          sso_domain: string | null;
          score_thresholds: { flag: number; alert: number; critical: number };
          created_at: string;
          deleted_at: string | null;
        };
      };
      users: {
        Row: {
          id: string;
          auth_user_id: string;
          organization_id: string;
          email: string;
          role: UserRole;
          disabled_at: string | null;
          created_at: string;
        };
      };
      sessions: {
        Row: {
          id: string;
          organization_id: string;
          integration_id: string | null;
          candidate_email: string | null;
          interview_external_id: string | null;
          expected_start: string | null;
          expected_end: string | null;
          started_at: string | null;
          ended_at: string | null;
          state: SessionState;
          risk_score: number;
          score_tier: ScoreTier;
          helper_version: string | null;
          helper_os: string | null;
          metadata: Record<string, unknown>;
          created_at: string;
        };
      };
      signals: {
        Row: {
          id: string;
          session_id: string;
          organization_id: string;
          kind: string;
          severity: 'info' | 'low' | 'medium' | 'high';
          first_seen: string;
          last_seen: string;
          evidence: Record<string, unknown>;
          matched_allowlist: boolean;
          matched_denylist_entry: string | null;
          weight: number;
          dedup_key: string;
          created_at: string;
        };
      };
      score_events: {
        Row: {
          id: number;
          session_id: string;
          organization_id: string;
          event_type: 'threshold_crossed' | 'recomputed';
          old_tier: ScoreTier | null;
          new_tier: ScoreTier | null;
          new_score: number;
          created_at: string;
        };
      };
    };
  };
}
