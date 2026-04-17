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
        Insert: Partial<Database['public']['Tables']['sessions']['Row']> & {
          id: string;
          organization_id: string;
        };
        Update: Partial<Database['public']['Tables']['sessions']['Row']>;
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
      appeals: {
        Row: {
          id: string;
          session_id: string;
          organization_id: string;
          signal_id: string | null;
          candidate_explanation: string;
          attachments: unknown[];
          submitted_at: string;
          resolution: 'granted' | 'denied' | null;
          resolved_by: string | null;
          resolved_at: string | null;
          resolution_notes: string | null;
        };
        Insert: Partial<Database['public']['Tables']['appeals']['Row']> & {
          id: string;
          session_id: string;
          organization_id: string;
          candidate_explanation: string;
        };
        Update: Partial<Database['public']['Tables']['appeals']['Row']>;
      };
      reviews: {
        Row: {
          id: string;
          session_id: string;
          organization_id: string;
          reviewer_id: string;
          decision: 'confirmed' | 'false_positive' | 'inconclusive';
          notes: string | null;
          decided_at: string;
        };
        Insert: Omit<Database['public']['Tables']['reviews']['Row'], 'decided_at'> & {
          decided_at?: string;
        };
      };
      manifests: {
        Row: {
          id: string;
          version: number;
          body: Record<string, unknown>;
          signature: Uint8Array | null;
          signing_keyid: string | null;
          status: 'proposed' | 'approved' | 'published' | 'superseded' | 'revoked';
          proposed_by: string | null;
          proposed_at: string;
          approved_by: string[];
          published_at: string | null;
          rationale: string | null;
        };
      };
      calendar_integrations: {
        Row: {
          id: string;
          organization_id: string;
          provider: 'google' | 'microsoft' | 'apple';
          last_sync_at: string | null;
          sync_cursor: string | null;
          created_at: string;
        };
      };
      billing_subscriptions: {
        Row: {
          id: string;
          organization_id: string;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          plan: 'starter' | 'team' | 'enterprise';
          status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'unpaid' | 'incomplete';
          current_period_start: string | null;
          current_period_end: string | null;
          canceled_at: string | null;
          created_at: string;
          updated_at: string;
        };
      };
      usage_counters: {
        Row: {
          organization_id: string;
          day: string;
          sessions_count: number;
          signals_count: number;
          updated_at: string;
        };
      };
    };
    Functions: {
      make_id: {
        Args: { prefix: string };
        Returns: string;
      };
    };
  };
}
