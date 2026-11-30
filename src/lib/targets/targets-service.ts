/**
 * Phase 2I — Targets & Performance Management API Service Client
 *
 * Connects to real PostgreSQL-backed /api/v1/targets endpoints.
 * Zero mock data, zero fallback fabrication.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'

function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)navigen_csrf=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const csrf = getCsrfToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  }
  if (csrf) headers['X-CSRF-Token'] = csrf

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...init,
    headers,
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || `HTTP ${res.status}`)
  }
  return res.json()
}

// ─── Types ───────────────────────────────────────────────────────────────────

export type TargetType =
  | 'sales_value'
  | 'sales_quantity'
  | 'sellout_quantity'
  | 'visit_count'
  | 'sample_quantity'
  | 'collection_value'

export type ScopeType =
  | 'company'
  | 'business_unit'
  | 'territory'
  | 'flm_team'
  | 'rep'
  | 'distributor'

export type PeriodType = 'monthly' | 'quarterly' | 'yearly' | 'custom'
export type TargetStatus = 'active' | 'inactive' | 'archived'

export interface Target {
  id: string
  name: string
  name_ar: string | null
  target_type: TargetType
  scope_type: ScopeType
  scope_id: string | null
  scope_name: string | null
  product_id: string | null
  product_name: string | null
  period_type: PeriodType
  period_start: string
  period_end: string
  target_value: string
  achieved_value: string | null
  achievement_pct: string | null
  status: TargetStatus
  notes: string | null
  created_by_id: string | null
  created_by_name: string | null
  updated_by_id: string | null
  created_at: string
  updated_at: string
}

export interface TargetListResponse {
  items: Target[]
  total: number
  page: number
  page_size: number
}

export interface TargetCreateRequest {
  name: string
  name_ar?: string
  target_type: TargetType
  scope_type: ScopeType
  scope_id?: string
  product_id?: string
  period_type: PeriodType
  period_start: string
  period_end: string
  target_value: number
  notes?: string
}

export interface TargetUpdateRequest {
  name?: string
  name_ar?: string
  target_value?: number
  scope_type?: ScopeType
  scope_id?: string
  product_id?: string
  period_type?: PeriodType
  period_start?: string
  period_end?: string
  status?: TargetStatus
  notes?: string
}

export interface TargetAchievementDetail {
  target_id: string
  target_type: TargetType
  target_value: string
  achieved_value: string
  achievement_pct: string
  formula: string
  source_table: string
  filters_applied: Record<string, unknown>
  period_start: string
  period_end: string
}

export interface TargetSummary {
  total_targets: number
  active_targets: number
  total_target_value: string
  total_achieved_value: string
  overall_attainment_pct: string | null
  by_type: Record<
    TargetType,
    {
      target_count: number
      target_value: string
      achieved_value: string
      attainment_pct: string | null
    }
  >
}

export interface RepLeaderboardEntry {
  rep_id: string
  rep_name: string
  target_count: number
  total_target_value: string
  total_achieved_value: string
  attainment_pct: string | null
}

export interface RepLeaderboard {
  items: RepLeaderboardEntry[]
  period_start: string | null
  period_end: string | null
}

export interface TargetListFilters {
  target_type?: TargetType
  scope_type?: ScopeType
  scope_id?: string
  product_id?: string
  period_type?: PeriodType
  status?: TargetStatus
  page?: number
  page_size?: number
}

// ─── API functions ────────────────────────────────────────────────────────────

function buildQuery(params: Record<string, string | number | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
  return parts.length ? `?${parts.join('&')}` : ''
}

export const targetsApi = {
  /** Create a new target (admin only). */
  createTarget(payload: TargetCreateRequest): Promise<Target> {
    return apiFetch('/targets', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  /** List targets scoped by the current user's role. */
  listTargets(filters: TargetListFilters = {}): Promise<TargetListResponse> {
    const query = buildQuery({
      target_type: filters.target_type,
      scope_type: filters.scope_type,
      scope_id: filters.scope_id,
      product_id: filters.product_id,
      period_type: filters.period_type,
      status: filters.status,
      page: filters.page ?? 1,
      page_size: filters.page_size ?? 20,
    })
    return apiFetch(`/targets${query}`)
  },

  /** Get a single target with live achievement calculation. */
  getTarget(targetId: string): Promise<Target> {
    return apiFetch(`/targets/${targetId}`)
  },

  /** Update a target (admin only). */
  updateTarget(targetId: string, payload: TargetUpdateRequest): Promise<Target> {
    return apiFetch(`/targets/${targetId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  },

  /** Archive a target (admin only). No hard deletes. */
  archiveTarget(targetId: string): Promise<Target> {
    return apiFetch(`/targets/${targetId}`, { method: 'DELETE' })
  },

  /** Get detailed achievement breakdown with formula and source info. */
  getAchievement(targetId: string): Promise<TargetAchievementDetail> {
    return apiFetch(`/targets/${targetId}/achievement`)
  },

  /** Get aggregate KPI summary across all visible targets. */
  getSummary(): Promise<TargetSummary> {
    return apiFetch('/targets/summary')
  },

  /** Get rep performance leaderboard (admin/FLM/BUM only). */
  getRepLeaderboard(periodStart?: string, periodEnd?: string): Promise<RepLeaderboard> {
    const query = buildQuery({ period_start: periodStart, period_end: periodEnd })
    return apiFetch(`/targets/rep-leaderboard${query}`)
  },
}
