import { useEffect, useState } from 'react'
import {
  FileText,
  Upload,
  Send,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  Sparkles,
  AlertTriangle,
} from 'lucide-react'
import { Button } from '@/ui/design-system/components/Button'
import { StatusPill } from '@/ui/design-system/components/StatusPill'
import { EmptyState } from '@/ui/design-system/components/EmptyState'
import { formatCurrency, formatDate } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { ocrApi, type InvoiceDocumentRecord } from '@/lib/ocr/ocr-service'
import { TelegramLinkModal } from './TelegramLinkModal'
import { OcrDocumentReviewDrawer } from './OcrDocumentReviewDrawer'

interface OcrDocumentInboxProps {
  onOpenUpload: () => void
  role?: string
}

function StatusIcon({ status }: { status: string }) {
  if (status === 'approved') return <CheckCircle size={14} style={{ color: 'var(--emerald, #10b981)' }} />
  if (status === 'rejected') return <XCircle size={14} style={{ color: 'var(--rose-text, #ef4444)' }} />
  if (status === 'needs_review' || status === 'extracted') return <Sparkles size={14} style={{ color: 'var(--amber, #f59e0b)' }} />
  if (status === 'failed') return <AlertTriangle size={14} style={{ color: 'var(--rose-text, #ef4444)' }} />
  return <Clock size={14} style={{ color: 'var(--muted-text)' }} />
}

export function OcrDocumentInbox({ onOpenUpload, role = 'admin' }: OcrDocumentInboxProps) {
  const { lang } = useT()

  const [documents, setDocuments] = useState<InvoiceDocumentRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState('all')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null)
  const [reviewDrawerOpen, setReviewDrawerOpen] = useState(false)
  const [telegramModalOpen, setTelegramModalOpen] = useState(false)

  const canReview = role === 'admin' || role === 'bum' || role === 'flm'

  const loadDocuments = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await ocrApi.getDocuments({
        status: statusFilter,
        source: sourceFilter,
        search: searchQuery,
      })
      setDocuments(res)
    } catch (err: any) {
      setError(err.message || 'Failed to load documents.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDocuments()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, sourceFilter])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    loadDocuments()
  }

  const handleRowClick = (docId: string) => {
    setSelectedDocId(docId)
    setReviewDrawerOpen(true)
  }

  // Summary counts
  const pendingCount = documents.filter((d) => d.status === 'needs_review' || d.status === 'extracted').length
  const approvedCount = documents.filter((d) => d.status === 'approved').length
  const rejectedCount = documents.filter((d) => d.status === 'rejected').length

  const inputStyle: React.CSSProperties = {
    padding: '8px 12px',
    borderRadius: '8px',
    border: '1px solid var(--border-soft)',
    background: 'var(--surface-raised)',
    color: 'var(--heading-text)',
    fontSize: '13px',
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Action Bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--heading-text)', margin: 0 }}>
            {lang === 'ar' ? 'وارد الفواتير المستخرجة (OCR)' : 'OCR Invoice Intake & Review'}
          </h2>
          <p style={{ fontSize: '12px', color: 'var(--muted-text)', margin: '4px 0 0' }}>
            {lang === 'ar'
              ? 'مستندات الفواتير المرفوعة عبر الموقع أو تيليجرام للمراجعة والاعتماد البشري.'
              : 'Invoice documents submitted via website or Telegram bot awaiting human verification.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Button variant="secondary" onClick={() => setTelegramModalOpen(true)}>
            <Send size={14} data-icon="inline-start" />
            {lang === 'ar' ? 'ربط تيليجرام' : 'Link Telegram'}
          </Button>
          <Button variant="primary" onClick={onOpenUpload}>
            <Upload size={14} data-icon="inline-start" />
            {lang === 'ar' ? 'رفع مستند' : 'Upload Document'}
          </Button>
        </div>
      </div>

      {/* Metric Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px' }}>
        <div className="panel" style={{ padding: '16px' }}>
          <span style={{ fontSize: '11px', color: 'var(--muted-text)', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
            {lang === 'ar' ? 'إجمالي المستندات' : 'Total Intake'}
          </span>
          <span style={{ fontSize: '24px', fontWeight: 700, color: 'var(--heading-text)' }}>{documents.length}</span>
        </div>

        <div className="panel" style={{ padding: '16px', borderColor: 'var(--amber, #f59e0b)' }}>
          <span style={{ fontSize: '11px', color: 'var(--amber, #f59e0b)', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
            {lang === 'ar' ? 'بانتظار المراجعة' : 'Needs Review'}
          </span>
          <span style={{ fontSize: '24px', fontWeight: 700, color: 'var(--amber, #f59e0b)' }}>{pendingCount}</span>
        </div>

        <div className="panel" style={{ padding: '16px', borderColor: 'var(--emerald, #10b981)' }}>
          <span style={{ fontSize: '11px', color: 'var(--emerald, #10b981)', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
            {lang === 'ar' ? 'معتمدة' : 'Approved'}
          </span>
          <span style={{ fontSize: '24px', fontWeight: 700, color: 'var(--emerald, #10b981)' }}>{approvedCount}</span>
        </div>

        <div className="panel" style={{ padding: '16px', borderColor: 'var(--rose-text, #ef4444)' }}>
          <span style={{ fontSize: '11px', color: 'var(--rose-text, #ef4444)', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
            {lang === 'ar' ? 'مرفوضة' : 'Rejected'}
          </span>
          <span style={{ fontSize: '24px', fontWeight: 700, color: 'var(--rose-text, #ef4444)' }}>{rejectedCount}</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div
        className="panel"
        style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}
      >
        <form
          onSubmit={handleSearchSubmit}
          style={{ flex: 1, minWidth: '180px', display: 'flex', gap: '6px' }}
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={lang === 'ar' ? 'بحث برقم المستند أو الفاتورة أو البائع...' : 'Search document #, invoice #, seller...'}
            style={{ ...inputStyle, flex: 1 }}
          />
          <Button variant="secondary" type="submit">
            {lang === 'ar' ? 'بحث' : 'Search'}
          </Button>
        </form>

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={inputStyle}>
          <option value="all">{lang === 'ar' ? 'جميع الحالات' : 'All Statuses'}</option>
          <option value="needs_review">{lang === 'ar' ? 'بانتظار المراجعة' : 'Needs Review'}</option>
          <option value="approved">{lang === 'ar' ? 'معتمدة' : 'Approved'}</option>
          <option value="rejected">{lang === 'ar' ? 'مرفوضة' : 'Rejected'}</option>
          <option value="failed">{lang === 'ar' ? 'فشلت' : 'Failed'}</option>
        </select>

        <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} style={inputStyle}>
          <option value="all">{lang === 'ar' ? 'جميع المصادر' : 'All Sources'}</option>
          <option value="website">{lang === 'ar' ? 'الموقع' : 'Website'}</option>
          <option value="telegram">{lang === 'ar' ? 'تيليجرام' : 'Telegram'}</option>
        </select>

        <Button variant="secondary" onClick={loadDocuments} disabled={loading} title="Refresh">
          <RefreshCw size={14} style={loading ? { animation: 'spin 1s linear infinite' } : undefined} />
        </Button>
      </div>

      {/* Error */}
      {error && (
        <div
          style={{
            padding: '14px 18px',
            background: 'rgba(239,68,68,0.08)',
            border: '1px solid var(--rose-text, #ef4444)',
            borderRadius: '10px',
            color: 'var(--rose-text, #ef4444)',
            fontSize: '13px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <AlertTriangle size={16} />
          {error}
        </div>
      )}

      {/* Documents Table */}
      <div
        className="panel"
        style={{ padding: 0, overflow: 'hidden' }}
      >
        {loading ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--muted-text)' }}>
            <RefreshCw size={24} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 12px', display: 'block' }} />
            {lang === 'ar' ? 'جاري التحميل...' : 'Loading documents...'}
          </div>
        ) : documents.length === 0 ? (
          <div style={{ padding: '48px' }}>
            <EmptyState message={lang === 'ar' ? 'لا توجد مستندات مطابقة.' : 'No intake documents found.'} />
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-soft)', background: 'var(--surface)' }}>
                  {[
                    lang === 'ar' ? 'رقم المستند' : 'Document #',
                    lang === 'ar' ? 'رقم الفاتورة' : 'Inv #',
                    lang === 'ar' ? 'البائع' : 'Seller',
                    lang === 'ar' ? 'الإجمالي' : 'Total',
                    lang === 'ar' ? 'المصدر' : 'Source',
                    lang === 'ar' ? 'الحالة' : 'Status',
                    lang === 'ar' ? 'الدقة' : 'Confidence',
                    lang === 'ar' ? 'التاريخ' : 'Date',
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: '10px 14px',
                        textAlign: 'start',
                        fontSize: '11px',
                        fontWeight: 600,
                        color: 'var(--muted-text)',
                        textTransform: 'uppercase',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => handleRowClick(doc.id)}
                    style={{
                      borderBottom: '1px solid var(--border-soft)',
                      cursor: 'pointer',
                      transition: 'background 0.12s ease',
                    }}
                    onMouseEnter={(e) => ((e.currentTarget as HTMLTableRowElement).style.background = 'var(--surface-raised)')}
                    onMouseLeave={(e) => ((e.currentTarget as HTMLTableRowElement).style.background = '')}
                  >
                    <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontWeight: 600, color: 'var(--navy, #1B3554)', whiteSpace: 'nowrap' }}>
                      {doc.document_number}
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--heading-text)' }}>
                      {doc.extracted_invoice_number || '—'}
                    </td>
                    <td style={{ padding: '12px 14px', color: 'var(--muted-text)', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {doc.seller_name || '—'}
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: 700, color: 'var(--heading-text)', textAlign: 'end', whiteSpace: 'nowrap' }}>
                      {doc.total_amount ? formatCurrency(doc.total_amount) : '—'}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 600,
                          background: doc.source === 'telegram' ? 'rgba(59,130,246,0.1)' : 'var(--surface)',
                          color: doc.source === 'telegram' ? '#3b82f6' : 'var(--muted-text)',
                        }}
                      >
                        {doc.source === 'telegram' ? <Send size={11} /> : <Upload size={11} />}
                        {doc.source.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <StatusIcon status={doc.status} />
                        <StatusPill status={doc.status} />
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', color: 'var(--heading-text)', fontWeight: 600 }}>
                      {doc.overall_confidence ? `${Number(doc.overall_confidence).toFixed(1)}%` : '—'}
                    </td>
                    <td style={{ padding: '12px 14px', color: 'var(--muted-text)', fontSize: '12px', whiteSpace: 'nowrap' }}>
                      {formatDate(doc.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Drawer Modal */}
      <OcrDocumentReviewDrawer
        documentId={selectedDocId}
        isOpen={reviewDrawerOpen}
        onClose={() => setReviewDrawerOpen(false)}
        onUpdated={loadDocuments}
        canReview={canReview}
      />

      {/* Telegram Linking Modal */}
      <TelegramLinkModal
        isOpen={telegramModalOpen}
        onClose={() => setTelegramModalOpen(false)}
      />
    </div>
  )
}
