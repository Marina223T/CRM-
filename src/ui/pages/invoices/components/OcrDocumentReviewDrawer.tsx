import { useState, useEffect } from 'react'
import {
  FileText,
  CheckCircle,
  XCircle,
  RefreshCw,
  AlertTriangle,
  Clock,
  Edit2,
  Save,
  Check,
  Sparkles,
  X,
} from 'lucide-react'
import { Drawer } from '@/ui/design-system/components/Drawer'
import { Button } from '@/ui/design-system/components/Button'
import { StatusPill } from '@/ui/design-system/components/StatusPill'
import { formatCurrency, formatDate } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { ocrApi, type InvoiceDocumentRecord, type InvoiceDocumentLineRecord } from '@/lib/ocr/ocr-service'

interface OcrDocumentReviewDrawerProps {
  documentId: string | null
  isOpen: boolean
  onClose: () => void
  onUpdated: () => void
  canReview?: boolean
}

const fieldStyle: React.CSSProperties = {
  padding: '6px 10px',
  borderRadius: '6px',
  border: '1px solid var(--border-soft)',
  background: 'var(--surface-raised)',
  color: 'var(--heading-text)',
  fontSize: '12px',
  width: '100%',
  boxSizing: 'border-box',
}

export function OcrDocumentReviewDrawer({
  documentId,
  isOpen,
  onClose,
  onUpdated,
  canReview = true,
}: OcrDocumentReviewDrawerProps) {
  const { lang } = useT()

  const [doc, setDoc] = useState<InvoiceDocumentRecord | null>(null)
  const [loading, setLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<'fields' | 'preview' | 'logs'>('fields')

  // Rejection
  const [rejecting, setRejecting] = useState(false)
  const [rejectionReason, setRejectionReason] = useState('')

  // Draft invoice conversion
  const [converting, setConverting] = useState(false)
  const [distributorId, setDistributorId] = useState('')
  const [orderId, setOrderId] = useState('')

  // Editing
  const [isEditing, setIsEditing] = useState(false)
  const [editedHeader, setEditedHeader] = useState<Record<string, any>>({})
  const [editedLines, setEditedLines] = useState<InvoiceDocumentLineRecord[]>([])

  const loadDocument = async (id: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await ocrApi.getDocumentDetails(id)
      setDoc(res)
      setEditedHeader({
        extracted_invoice_number: res.extracted_invoice_number || '',
        extracted_invoice_date: res.extracted_invoice_date || '',
        extracted_due_date: res.extracted_due_date || '',
        seller_name: res.seller_name || '',
        buyer_name: res.buyer_name || '',
        total_amount: res.total_amount || 0,
        currency: res.currency || 'EGP',
      })
      setEditedLines(res.lines || [])
    } catch (err: any) {
      setError(err.message || 'Failed to load document details.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isOpen && documentId) {
      loadDocument(documentId)
      setIsEditing(false)
      setRejecting(false)
      setConverting(false)
      setActiveTab('fields')
    } else {
      setDoc(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, documentId])

  const handleApprove = async () => {
    if (!doc) return
    setActionLoading(true)
    try {
      await ocrApi.reviewDocument(doc.id, 'approve')
      await loadDocument(doc.id)
      onUpdated()
    } catch (err: any) {
      alert(err.message || 'Approval failed.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleReject = async () => {
    if (!doc) return
    if (!rejectionReason.trim()) {
      alert(lang === 'ar' ? 'يرجى كتابة سبب الرفض.' : 'Please enter a rejection reason.')
      return
    }
    setActionLoading(true)
    try {
      await ocrApi.reviewDocument(doc.id, 'reject', undefined, rejectionReason)
      setRejecting(false)
      setRejectionReason('')
      await loadDocument(doc.id)
      onUpdated()
    } catch (err: any) {
      alert(err.message || 'Rejection failed.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleRetry = async () => {
    if (!doc) return
    setActionLoading(true)
    try {
      await ocrApi.reviewDocument(doc.id, 'retry')
      await loadDocument(doc.id)
      onUpdated()
    } catch (err: any) {
      alert(err.message || 'Retry failed.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSaveCorrections = async () => {
    if (!doc) return
    setActionLoading(true)
    try {
      await ocrApi.reviewDocument(doc.id, 'correct', { ...editedHeader, lines: editedLines })
      setIsEditing(false)
      await loadDocument(doc.id)
      onUpdated()
    } catch (err: any) {
      alert(err.message || 'Failed to save corrections.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleCreateDraft = async () => {
    if (!doc) return
    if (!distributorId.trim() || !orderId.trim()) {
      alert(lang === 'ar' ? 'يرجى إدخال معرف الموزع وأمر التوريد.' : 'Please provide distributor ID and order ID.')
      return
    }
    setActionLoading(true)
    try {
      const res = await ocrApi.createDraftInvoice(doc.id, distributorId, orderId)
      alert(res.message)
      setConverting(false)
      await loadDocument(doc.id)
      onUpdated()
    } catch (err: any) {
      alert(err.message || 'Draft creation failed.')
    } finally {
      setActionLoading(false)
    }
  }

  const tabButtonStyle = (active: boolean): React.CSSProperties => ({
    padding: '10px 16px',
    background: 'none',
    border: 'none',
    borderBottom: active ? '2px solid var(--navy, #1B3554)' : '2px solid transparent',
    color: active ? 'var(--navy, #1B3554)' : 'var(--muted-text)',
    fontWeight: active ? 700 : 500,
    fontSize: '12px',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    transition: 'all 0.15s ease',
  })

  const panelCardStyle: React.CSSProperties = {
    padding: '12px 14px',
    background: 'var(--surface)',
    border: '1px solid var(--border-soft)',
    borderRadius: '8px',
  }

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      kicker="OCR Invoice Review"
      title={doc ? `${doc.document_number} — ${doc.status.toUpperCase()}` : 'OCR Document Review'}
    >
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {loading ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--muted-text)' }}>
            <RefreshCw size={24} style={{ display: 'block', margin: '0 auto 12px', animation: 'spin 1s linear infinite' }} />
            {lang === 'ar' ? 'جاري تحميل بيانات الفاتورة...' : 'Loading extracted document...'}
          </div>
        ) : error || !doc ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--rose-text, #ef4444)' }}>
            <AlertTriangle size={32} style={{ display: 'block', margin: '0 auto 12px' }} />
            <p>{error || 'Document not found.'}</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
            {/* Status banner */}
            <div
              style={{
                padding: '12px 16px',
                background: 'var(--surface)',
                borderBottom: '1px solid var(--border-soft)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <StatusPill status={doc.status} />
                <span style={{ fontSize: '12px', color: 'var(--muted-text)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={12} /> {formatDate(doc.created_at)}
                </span>
                <span
                  style={{
                    fontSize: '11px',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    background: 'var(--surface-raised)',
                    fontFamily: 'monospace',
                    color: 'var(--muted-text)',
                  }}
                >
                  {doc.source.toUpperCase()}
                </span>
              </div>
              {doc.overall_confidence && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}>
                  <Sparkles size={14} style={{ color: 'var(--amber, #f59e0b)' }} />
                  <span style={{ color: 'var(--muted-text)' }}>{lang === 'ar' ? 'دقة الاستخراج:' : 'OCR Confidence:'}</span>
                  <strong style={{ color: 'var(--navy, #1B3554)' }}>{Number(doc.overall_confidence).toFixed(1)}%</strong>
                </div>
              )}
            </div>

            {/* Validation warnings */}
            {(doc.validation_errors.length > 0 || doc.validation_warnings.length > 0) && (
              <div
                style={{
                  padding: '10px 16px',
                  background: 'rgba(245,158,11,0.08)',
                  borderBottom: '1px solid rgba(245,158,11,0.3)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                }}
              >
                {doc.validation_errors.map((e, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--rose-text, #ef4444)', fontWeight: 600 }}>
                    <XCircle size={13} style={{ flexShrink: 0 }} /> {e}
                  </div>
                ))}
                {doc.validation_warnings.map((w, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--amber, #f59e0b)' }}>
                    <AlertTriangle size={13} style={{ flexShrink: 0 }} /> {w}
                  </div>
                ))}
              </div>
            )}

            {/* Tab bar */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border-soft)', background: 'var(--surface-raised)' }}>
              <button style={tabButtonStyle(activeTab === 'fields')} onClick={() => setActiveTab('fields')}>
                {lang === 'ar' ? 'البيانات المستخرجة' : 'Extracted Fields & Items'}
              </button>
              <button style={tabButtonStyle(activeTab === 'preview')} onClick={() => setActiveTab('preview')}>
                {lang === 'ar' ? 'المستند الأصلي' : 'Original Document'}
              </button>
              <button style={tabButtonStyle(activeTab === 'logs')} onClick={() => setActiveTab('logs')}>
                {lang === 'ar' ? 'سجل التدقيق' : 'Audit Log'}
              </button>
            </div>

            {/* Tab content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>

              {/* ═══ TAB: FIELDS ═══ */}
              {activeTab === 'fields' && (
                <>
                  {/* Header summary cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                    {/* Invoice Number */}
                    <div style={panelCardStyle}>
                      <span style={{ fontSize: '11px', color: 'var(--muted-text)', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                        {lang === 'ar' ? 'رقم الفاتورة' : 'Invoice Number'}
                      </span>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editedHeader.extracted_invoice_number}
                          onChange={(e) => setEditedHeader({ ...editedHeader, extracted_invoice_number: e.target.value })}
                          style={fieldStyle}
                        />
                      ) : (
                        <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--heading-text)' }}>
                          {doc.extracted_invoice_number || '—'}
                        </span>
                      )}
                    </div>

                    {/* Invoice Date */}
                    <div style={panelCardStyle}>
                      <span style={{ fontSize: '11px', color: 'var(--muted-text)', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                        {lang === 'ar' ? 'تاريخ الفاتورة' : 'Invoice Date'}
                      </span>
                      {isEditing ? (
                        <input
                          type="date"
                          value={editedHeader.extracted_invoice_date}
                          onChange={(e) => setEditedHeader({ ...editedHeader, extracted_invoice_date: e.target.value })}
                          style={fieldStyle}
                        />
                      ) : (
                        <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--heading-text)' }}>
                          {doc.extracted_invoice_date ? formatDate(doc.extracted_invoice_date) : '—'}
                        </span>
                      )}
                    </div>

                    {/* Seller */}
                    <div style={panelCardStyle}>
                      <span style={{ fontSize: '11px', color: 'var(--muted-text)', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                        {lang === 'ar' ? 'البائع' : 'Seller'}
                      </span>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editedHeader.seller_name}
                          onChange={(e) => setEditedHeader({ ...editedHeader, seller_name: e.target.value })}
                          style={fieldStyle}
                        />
                      ) : (
                        <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--heading-text)', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
                          {doc.seller_name || '—'}
                        </span>
                      )}
                    </div>

                    {/* Total Amount */}
                    <div style={{ ...panelCardStyle, borderColor: 'var(--navy, #1B3554)' }}>
                      <span style={{ fontSize: '11px', color: 'var(--navy, #1B3554)', textTransform: 'uppercase', display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                        {lang === 'ar' ? 'الإجمالي' : 'Total Amount'}
                      </span>
                      {isEditing ? (
                        <input
                          type="number"
                          step="0.01"
                          value={editedHeader.total_amount}
                          onChange={(e) => setEditedHeader({ ...editedHeader, total_amount: parseFloat(e.target.value) || 0 })}
                          style={fieldStyle}
                        />
                      ) : (
                        <span style={{ fontWeight: 700, fontSize: '16px', color: 'var(--navy, #1B3554)' }}>
                          {doc.total_amount ? formatCurrency(doc.total_amount) : '—'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Line items table */}
                  <div style={{ border: '1px solid var(--border-soft)', borderRadius: '8px', overflow: 'hidden' }}>
                    <div
                      style={{
                        padding: '10px 14px',
                        background: 'var(--surface)',
                        borderBottom: '1px solid var(--border-soft)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span style={{ fontWeight: 600, fontSize: '12px', color: 'var(--heading-text)' }}>
                        {lang === 'ar' ? `بنود الفاتورة (${editedLines.length} بند)` : `Invoice Line Items (${editedLines.length})`}
                      </span>
                      {canReview && (
                        <Button
                          variant="secondary"
                          onClick={() => (isEditing ? handleSaveCorrections() : setIsEditing(true))}
                          disabled={actionLoading}
                        >
                          {isEditing ? <Save size={13} data-icon="inline-start" /> : <Edit2 size={13} data-icon="inline-start" />}
                          {isEditing ? (lang === 'ar' ? 'حفظ' : 'Save Changes') : (lang === 'ar' ? 'تعديل' : 'Edit Items')}
                        </Button>
                      )}
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                        <thead>
                          <tr style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border-soft)' }}>
                            {['#', lang === 'ar' ? 'الوصف' : 'Description', lang === 'ar' ? 'الكمية' : 'Qty', lang === 'ar' ? 'السعر' : 'Price', lang === 'ar' ? 'الإجمالي' : 'Total', lang === 'ar' ? 'مطابقة' : 'Product Match'].map((h) => (
                              <th key={h} style={{ padding: '8px 12px', textAlign: 'start', fontWeight: 600, color: 'var(--muted-text)', fontSize: '11px', textTransform: 'uppercase' }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {editedLines.length === 0 ? (
                            <tr>
                              <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: 'var(--muted-text)', fontSize: '12px' }}>
                                {lang === 'ar' ? 'لم يتم استخراج بنود تفصيلية.' : 'No line items detected.'}
                              </td>
                            </tr>
                          ) : (
                            editedLines.map((line, idx) => (
                              <tr key={line.id || idx} style={{ borderBottom: '1px solid var(--border-soft)' }}>
                                <td style={{ padding: '8px 12px', fontFamily: 'monospace', color: 'var(--muted-text)' }}>{line.line_number}</td>
                                <td style={{ padding: '8px 12px' }}>
                                  {isEditing ? (
                                    <input type="text" value={line.description || ''} onChange={(e) => { const n = [...editedLines]; n[idx] = { ...n[idx], description: e.target.value }; setEditedLines(n) }} style={{ ...fieldStyle, width: '160px' }} />
                                  ) : (
                                    <span style={{ fontWeight: 500, color: 'var(--heading-text)' }}>{line.description || '—'}</span>
                                  )}
                                </td>
                                <td style={{ padding: '8px 12px' }}>
                                  {isEditing ? (
                                    <input type="number" step="1" value={line.quantity || 0} onChange={(e) => { const n = [...editedLines]; n[idx] = { ...n[idx], quantity: parseFloat(e.target.value) || 0 }; setEditedLines(n) }} style={{ ...fieldStyle, width: '70px' }} />
                                  ) : (
                                    <span style={{ fontFamily: 'monospace' }}>{line.quantity ?? '—'}</span>
                                  )}
                                </td>
                                <td style={{ padding: '8px 12px' }}>
                                  {isEditing ? (
                                    <input type="number" step="0.01" value={line.unit_price || 0} onChange={(e) => { const n = [...editedLines]; n[idx] = { ...n[idx], unit_price: parseFloat(e.target.value) || 0 }; setEditedLines(n) }} style={{ ...fieldStyle, width: '90px' }} />
                                  ) : (
                                    <span style={{ fontFamily: 'monospace' }}>{line.unit_price ? formatCurrency(line.unit_price) : '—'}</span>
                                  )}
                                </td>
                                <td style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--navy, #1B3554)', fontFamily: 'monospace' }}>
                                  {line.line_total ? formatCurrency(line.line_total) : '—'}
                                </td>
                                <td style={{ padding: '8px 12px' }}>
                                  {line.matched_product_name ? (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '4px', background: 'rgba(16,185,129,0.1)', color: 'var(--emerald, #10b981)', fontSize: '11px', fontWeight: 600 }}>
                                      <Check size={11} /> {line.matched_product_name}
                                    </span>
                                  ) : (
                                    <span style={{ color: 'var(--muted-text)', fontSize: '11px' }}>{lang === 'ar' ? 'غير مطابق' : 'Unmatched'}</span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Rejection input panel */}
                  {rejecting && (
                    <div
                      style={{
                        padding: '14px 16px',
                        background: 'rgba(239,68,68,0.06)',
                        border: '1px solid var(--rose-text, #ef4444)',
                        borderRadius: '10px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--rose-text, #ef4444)' }}>
                        {lang === 'ar' ? 'سبب رفض المستند (إلزامي):' : 'Rejection Reason (Mandatory):'}
                      </span>
                      <textarea
                        rows={3}
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder={lang === 'ar' ? 'اكتب سبب رفض الفاتورة...' : 'Explain why this extraction is rejected...'}
                        style={{ ...fieldStyle, resize: 'vertical' }}
                      />
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        <Button variant="secondary" onClick={() => setRejecting(false)}>
                          {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                        </Button>
                        <button
                          onClick={handleReject}
                          disabled={actionLoading || !rejectionReason.trim()}
                          style={{
                            padding: '8px 16px',
                            borderRadius: '8px',
                            border: 'none',
                            background: 'var(--rose-text, #ef4444)',
                            color: '#fff',
                            fontWeight: 600,
                            fontSize: '13px',
                            cursor: actionLoading || !rejectionReason.trim() ? 'not-allowed' : 'pointer',
                            opacity: actionLoading || !rejectionReason.trim() ? 0.5 : 1,
                          }}
                        >
                          {lang === 'ar' ? 'تأكيد الرفض' : 'Confirm Rejection'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Draft invoice conversion panel */}
                  {converting && (
                    <div
                      style={{
                        padding: '14px 16px',
                        background: 'rgba(16,185,129,0.06)',
                        border: '1px solid var(--emerald, #10b981)',
                        borderRadius: '10px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--emerald, #10b981)' }}>
                        {lang === 'ar' ? 'تحويل المستند المعتمد إلى مسودة فاتورة:' : 'Convert Approved OCR Document to Draft Invoice:'}
                      </span>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div>
                          <label style={{ fontSize: '11px', color: 'var(--muted-text)', display: 'block', marginBottom: '4px' }}>
                            {lang === 'ar' ? 'معرف الموزع:' : 'Distributor ID:'}
                          </label>
                          <input type="text" value={distributorId} onChange={(e) => setDistributorId(e.target.value)} placeholder="Distributor UUID" style={fieldStyle} />
                        </div>
                        <div>
                          <label style={{ fontSize: '11px', color: 'var(--muted-text)', display: 'block', marginBottom: '4px' }}>
                            {lang === 'ar' ? 'معرف أمر التوريد:' : 'Sell-in Order ID:'}
                          </label>
                          <input type="text" value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="Sell-in Order UUID" style={fieldStyle} />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        <Button variant="secondary" onClick={() => setConverting(false)}>
                          {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                        </Button>
                        <Button
                          variant="primary"
                          onClick={handleCreateDraft}
                          disabled={actionLoading || !distributorId.trim() || !orderId.trim()}
                          loading={actionLoading}
                        >
                          {lang === 'ar' ? 'إنشاء مسودة الفاتورة' : 'Create Draft Invoice'}
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* ═══ TAB: PREVIEW ═══ */}
              {activeTab === 'preview' && (
                <div
                  style={{
                    minHeight: '500px',
                    border: '1px solid var(--border-soft)',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    background: '#1e1e1e',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {doc.mime_type === 'application/pdf' ? (
                    <iframe
                      src={ocrApi.getDocumentFileUrl(doc.id)}
                      style={{ width: '100%', height: '600px', border: 'none' }}
                      title="PDF Preview"
                    />
                  ) : (
                    <img
                      src={ocrApi.getDocumentFileUrl(doc.id)}
                      alt="Invoice Preview"
                      style={{ maxHeight: '600px', objectFit: 'contain', margin: 'auto' }}
                    />
                  )}
                </div>
              )}

              {/* ═══ TAB: LOGS ═══ */}
              {activeTab === 'logs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <h4 style={{ margin: 0, fontSize: '11px', fontWeight: 600, color: 'var(--muted-text)', textTransform: 'uppercase' }}>
                    {lang === 'ar' ? 'سجل التدقيق البشري' : 'Human Review Logs'}
                  </h4>
                  <div style={{ border: '1px solid var(--border-soft)', borderRadius: '8px', overflow: 'hidden' }}>
                    {(doc.review_logs || []).length === 0 ? (
                      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--muted-text)', fontSize: '12px' }}>
                        {lang === 'ar' ? 'لا يوجد سجلات بعد.' : 'No review logs yet.'}
                      </div>
                    ) : (
                      doc.review_logs?.map((log) => (
                        <div
                          key={log.id}
                          style={{
                            padding: '12px 14px',
                            borderBottom: '1px solid var(--border-soft)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: '12px',
                          }}
                        >
                          <div>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--navy, #1B3554)', textTransform: 'uppercase' }}>
                              {log.action}
                            </span>
                            {log.notes && <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--muted-text)' }}>{log.notes}</p>}
                            {log.field_name && (
                              <p style={{ margin: '3px 0 0', fontSize: '11px', color: 'var(--muted-text)' }}>
                                <code style={{ fontFamily: 'monospace' }}>{log.field_name}:</code>{' '}
                                {log.previous_value || 'null'} → <strong>{log.new_value}</strong>
                              </p>
                            )}
                          </div>
                          <span style={{ fontSize: '11px', color: 'var(--muted-text)', flexShrink: 0 }}>
                            {formatDate(log.created_at)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* ══ Bottom Actions Bar ══ */}
            <div
              style={{
                padding: '12px 16px',
                borderTop: '1px solid var(--border-soft)',
                background: 'var(--surface)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <Button variant="secondary" onClick={handleRetry} disabled={actionLoading}>
                <RefreshCw size={13} data-icon="inline-start" />
                {lang === 'ar' ? 'إعادة OCR' : 'Retry OCR'}
              </Button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {canReview && doc.status === 'needs_review' && (
                  <>
                    <button
                      onClick={() => setRejecting(true)}
                      disabled={actionLoading || rejecting}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: '1px solid var(--rose-text, #ef4444)',
                        background: 'rgba(239,68,68,0.08)',
                        color: 'var(--rose-text, #ef4444)',
                        fontWeight: 600,
                        fontSize: '13px',
                        cursor: actionLoading || rejecting ? 'not-allowed' : 'pointer',
                        opacity: actionLoading || rejecting ? 0.5 : 1,
                      }}
                    >
                      <XCircle size={14} />
                      {lang === 'ar' ? 'رفض' : 'Reject'}
                    </button>
                    <Button variant="primary" onClick={handleApprove} disabled={actionLoading} loading={actionLoading}>
                      <CheckCircle size={14} data-icon="inline-start" />
                      {lang === 'ar' ? 'اعتماد الاستخراج' : 'Approve Extraction'}
                    </Button>
                  </>
                )}

                {canReview && doc.status === 'approved' && !doc.created_draft_invoice_id && (
                  <Button variant="primary" onClick={() => setConverting(true)} disabled={actionLoading || converting}>
                    <FileText size={14} data-icon="inline-start" />
                    {lang === 'ar' ? 'إنشاء مسودة فاتورة' : 'Create Draft Invoice'}
                  </Button>
                )}

                <Button variant="secondary" onClick={onClose}>
                  <X size={14} data-icon="inline-start" />
                  {lang === 'ar' ? 'إغلاق' : 'Close'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  )
}
