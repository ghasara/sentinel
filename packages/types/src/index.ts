/**
 * Shared domain types. Phase 1 expands this; Phase 2 generates from the DB.
 *
 * See docs/technical.md §13 for the authoritative schema.
 */

export type OrganizationId = string; // `org_${string}`
export type UserId = string; // `usr_${string}`
export type SessionId = string; // `sess_${string}`
export type SignalId = string; // `sig_${string}`

export type Role = 'admin' | 'reviewer' | 'interviewer';
export type SessionState = 'pending' | 'active' | 'inactive' | 'ended' | 'expired';
export type ScoreTier = 'clean' | 'flag' | 'alert' | 'critical';
