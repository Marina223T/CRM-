/**
 * Phase 2K — Production OCR & Telegram Integration API Client
 * Real database records only. Zero mock data.
 */

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL
    ? process.env.NEXT_PUBLIC_API_URL
    : 'http://localhost:8000/api/v1') + '/ocr'

function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)navigen_csrf=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

function csrfFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = getCsrfToken()
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
  }
  if (token) headers['X-CSRF-Token'] = token
  const credentials = init.credentials ?? 'include'
  return fetch(url, { ...init, headers, credentials })
}

export interface InvoiceDocumentLineRecord {
  id: string
  line_number: number
  description: string | null
  product_code: string | null
  matched_product_id: string | null
  matched_product_name: string | null
  match_confidence: number | null
  batch_number: string | null
  expiry_date: string | null
  quantity: number | null
  unit_of_measure: string | null
  unit_price: number | null
  discount: number
  tax_rate: number | null
  tax_amount: number | null
  line_subtotal: number | null
  line_total: number | null
  line_confidence: number | null
  is_manually_corrected: boolean
}

export interface OCRJobRecord {
  id: string
  job_status: string
  ocr_engine: string
  attempt_number: number
  error_message: string | null
  execution_time_ms: number | null
  started_at: string | null
  completed_at: string | null
  created_at: string
}

export interface InvoiceReviewLogRecord {
  id: string
  action: string
  field_name: string | null
  previous_value: string | null
  new_value: string | null
  notes: string | null
  actor_id: string
  actor_name: string | null
  created_at: string
}

export interface InvoiceDocumentRecord {
  id: string
  document_number: string
  original_filename: string
  file_size_bytes: number
  mime_type: string
  page_count: number
  source: 'website' | 'telegram' | string
  status: 'uploaded' | 'queued' | 'processing' | 'extracted' | 'needs_review' | 'approved' | 'rejected' | 'failed' | string
  extracted_invoice_number: string | null
  extracted_invoice_date: string | null
  extracted_due_date: string | null
  seller_name: string | null
  seller_tax_id: string | null
  buyer_name: string | null
  buyer_tax_id: string | null
  currency: string
  payment_terms: string | null
  purchase_order_ref: string | null
  subtotal: number | null
  discount_total: number | null
  taxable_amount: number | null
  tax_amount: number | null
  additional_charges: number | null
  total_amount: number | null
  amount_paid: number | null
  remaining_balance: number | null
  distributor_id: string | null
  distributor_name: string | null
  created_draft_invoice_id: string | null
  overall_confidence: number | null
  validation_errors: string[]
  validation_warnings: string[]
  field_confidences: Record<string, number>
  raw_text?: string | null
  rejection_reason: string | null
  submitted_by_id: string
  submitted_by_name: string | null
  reviewed_by_id: string | null
  reviewed_by_name: string | null
  reviewed_at: string | null
  created_at: string
  updated_at: string
  lines?: InvoiceDocumentLineRecord[]
  jobs?: OCRJobRecord[]
  review_logs?: InvoiceReviewLogRecord[]
}

export interface TelegramLinkTokenResponse {
  linking_token: string
  expires_at: string
  bot_username: string | null
}

export const ocrApi = {
  /**
   * Upload an invoice photograph or PDF document for OCR intake.
   */
  async uploadDocument(file: File, autoProcess: boolean = true): Promise<InvoiceDocumentRecord> {
    const formData = new FormData()
    formData.append('file', file)

    const res = await csrfFetch(`${API_BASE}/upload?auto_process=${autoProcess}`, {
      method: 'POST',
      body: formData,
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to upload document.' }))
      throw new Error(err.detail || 'Upload failed')
    }
    return res.json()
  },

  /**
   * List intake documents with optional filters.
   */
  async getDocuments(params?: {
    status?: string
    source?: string
    search?: string
    limit?: number
    offset?: number
  }): Promise<InvoiceDocumentRecord[]> {
    const query = new URLSearchParams()
    if (params?.status && params.status !== 'all') query.set('status', params.status)
    if (params?.source && params.source !== 'all') query.set('source', params.source)
    if (params?.search) query.set('search', params.search)
    if (params?.limit) query.set('limit', String(params.limit))
    if (params?.offset) query.set('offset', String(params.offset))

    const res = await csrfFetch(`${API_BASE}/documents?${query.toString()}`)
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to load documents.' }))
      throw new Error(err.detail || 'Failed to load documents')
    }
    return res.json()
  },

  /**
   * Get full details of an intake document including lines and logs.
   */
  async getDocumentDetails(documentId: string): Promise<InvoiceDocumentRecord> {
    const res = await csrfFetch(`${API_BASE}/documents/${documentId}`)
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to load document details.' }))
      throw new Error(err.detail || 'Failed to load document')
    }
    return res.json()
  },

  /**
   * File preview URL.
   */
  getDocumentFileUrl(documentId: string): string {
    return `${API_BASE}/documents/${documentId}/file`
  },

  /**
   * Human review action: approve, reject, correct, retry.
   */
  async reviewDocument(
    documentId: string,
    action: 'approve' | 'reject' | 'correct' | 'retry',
    updates?: Record<string, any>,
    rejectionReason?: string
  ): Promise<InvoiceDocumentRecord> {
    const res = await csrfFetch(`${API_BASE}/documents/${documentId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        updates,
        rejection_reason: rejectionReason,
      }),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Review action failed.' }))
      throw new Error(err.detail || 'Review action failed')
    }
    return res.json()
  },

  /**
   * Explicitly convert an approved OCR document to a Navigen Draft Invoice.
   */
  async createDraftInvoice(
    documentId: string,
    distributorId: string,
    orderId: string
  ): Promise<{ status: string; draft_invoice_id: string; invoice_number: string; message: string }> {
    const res = await csrfFetch(`${API_BASE}/documents/${documentId}/create-draft-invoice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        distributor_id: distributorId,
        order_id: orderId,
      }),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to create draft invoice.' }))
      throw new Error(err.detail || 'Failed to create draft invoice')
    }
    return res.json()
  },

  /**
   * Generate a secure, 15-minute single-use token to link a Telegram account.
   */
  async generateTelegramLinkToken(): Promise<TelegramLinkTokenResponse> {
    const res = await csrfFetch(`${API_BASE}/telegram/generate-link-token`, {
      method: 'POST',
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to generate link token.' }))
      throw new Error(err.detail || 'Failed to generate link token')
    }
    return res.json()
  },
}
