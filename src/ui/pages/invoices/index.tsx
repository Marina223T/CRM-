import { useEffect, useState } from 'react'
import { FileText, Plus, RefreshCw, AlertCircle } from 'lucide-react'
import { Button } from '@/ui/design-system/components/Button'
import { EmptyState } from '@/ui/design-system/components/EmptyState'
import { StatusPill } from '@/ui/design-system/components/StatusPill'
import { formatCurrency, formatDate } from '@/lib/format'
import { useT } from '@/lib/i18n'
import {
  invoiceApi,
  type InvoiceRecord,
  type InvoiceSummaryKPIs,
} from '@/lib/invoices/invoice-service'
import { CreateManualInvoiceModal } from './components/CreateManualInvoiceModal'

export interface InvoicesPageProps {
  onAdd?: () => void
  onItem?: (invoice: InvoiceRecord) => void
  filter?: string | null
  onClearFilter?: () => void
  role?: 'admin' | 'rep' | string
  currentUserName?: string
}

export default function InvoicesPage({
  filter,
  role = 'admin',
}: InvoicesPageProps) {
  const { t, lang } = useT()

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([])
  const [kpis, setKpis] = useState<InvoiceSummaryKPIs | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState(filter || 'all')
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null)
  const [issuingId, setIssuingId] = useState<string | null>(null)

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const [invRes, kpiRes] = await Promise.all([
        invoiceApi.getInvoices({ page_size: 100 }),
        invoiceApi.getSummaryKPIs(),
      ])
      setInvoices(invRes.items || [])
      setKpis(kpiRes)
    } catch (err: any) {
      console.error('Failed to load invoices:', err)
      setError(err.message || 'Failed to connect to invoice server.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleIssueInvoice = async (id: string) => {
    setIssuingId(id)
    try {
      await invoiceApi.issueInvoice(id)
      await loadData()
      if (selectedInvoice && selectedInvoice.id === id) {
        const updated = await invoiceApi.getInvoice(id)
        setSelectedInvoice(updated)
      }
    } catch (err: any) {
      alert(err.message || 'Failed to issue invoice.')
    } finally {
      setIssuingId(null)
    }
  }

  const filteredInvoices = invoices.filter((inv) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      const matchNum = inv.invoice_number.toLowerCase().includes(q)
      const matchDist = (inv.distributor_name || '').toLowerCase().includes(q)
      if (!matchNum && !matchDist) return false
    }
    if (statusFilter !== 'all' && inv.status.toLowerCase() !== statusFilter.toLowerCase()) {
      return false
    }
    return true
  })

  return (
    <section className="content">
      <div className="page-intro">
        <div>
          <span className="eyebrow">
            <FileText /> Commercial Sales Invoices
          </span>
          <h1>Invoices & Accounts Receivable</h1>
          <p className="story">
            Generate, issue, and manage commercial sales invoices backed strictly by confirmed Sell-in deliveries.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <Button variant="secondary" onClick={loadData} disabled={loading}>
            <RefreshCw size={16} data-icon="inline-start" /> Refresh
          </Button>
          <Button variant="primary" onClick={() => setCreateModalOpen(true)}>
            <Plus data-icon="inline-start" /> Create Invoice
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px',
          margin: '28px 0 24px',
        }}
      >
        <div className="panel" style={{ padding: '20px' }}>
          <span style={{ fontSize: '12px', color: 'var(--muted-text)', textTransform: 'uppercase' }}>
            Total Invoiced
          </span>
          <strong style={{ display: 'block', fontSize: '24px', color: 'var(--heading-text)', marginTop: '4px' }}>
            {kpis ? formatCurrency(Number(kpis.total_invoiced_value_egp), 'EGP', lang) : '—'}
          </strong>
          <span style={{ fontSize: '12px', color: 'var(--muted-text)', marginTop: '4px' }}>
            {kpis?.issued_invoices_count || 0} active issued invoices
          </span>
        </div>

        <div className="panel" style={{ padding: '20px' }}>
          <span style={{ fontSize: '12px', color: 'var(--muted-text)', textTransform: 'uppercase' }}>
            Net Receivable
          </span>
          <strong style={{ display: 'block', fontSize: '24px', color: 'var(--green-text, #16a34a)', marginTop: '4px' }}>
            {kpis ? formatCurrency(Number(kpis.net_receivable_egp), 'EGP', lang) : '—'}
          </strong>
          <span style={{ fontSize: '12px', color: 'var(--muted-text)', marginTop: '4px' }}>
            Total outstanding before payments
          </span>
        </div>

        <div className="panel" style={{ padding: '20px' }}>
          <span style={{ fontSize: '12px', color: 'var(--muted-text)', textTransform: 'uppercase' }}>
            Total Credits
          </span>
          <strong style={{ display: 'block', fontSize: '24px', color: 'var(--blue-text, #3b82f6)', marginTop: '4px' }}>
            {kpis ? formatCurrency(Number(kpis.total_credited_value_egp), 'EGP', lang) : '—'}
          </strong>
          <span style={{ fontSize: '12px', color: 'var(--muted-text)', marginTop: '4px' }}>
            Approved credit notes
          </span>
        </div>

        <div className="panel" style={{ padding: '20px' }}>
          <span style={{ fontSize: '12px', color: 'var(--muted-text)', textTransform: 'uppercase' }}>
            Overdue Receivable
          </span>
          <strong style={{ display: 'block', fontSize: '24px', color: Number(kpis?.overdue_receivable_egp || 0) > 0 ? 'var(--rose-text, #ef4444)' : 'var(--heading-text)', marginTop: '4px' }}>
            {kpis ? formatCurrency(Number(kpis.overdue_receivable_egp), 'EGP', lang) : '—'}
          </strong>
          <span style={{ fontSize: '12px', color: 'var(--muted-text)', marginTop: '4px' }}>
            Past due date
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
        <input
          type="search"
          placeholder="Search by invoice number or distributor..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            flex: 1,
            padding: '10px 14px',
            borderRadius: '8px',
            border: '1px solid var(--border-soft)',
            background: 'var(--surface-raised)',
            color: 'var(--heading-text)',
            fontSize: '14px',
          }}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            border: '1px solid var(--border-soft)',
            background: 'var(--surface-raised)',
            color: 'var(--heading-text)',
            fontSize: '14px',
          }}
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="issued">Issued</option>
          <option value="partially_credited">Partially Credited</option>
          <option value="fully_credited">Fully Credited</option>
          <option value="voided">Voided</option>
        </select>
      </div>

      {/* Main List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--muted-text)' }}>
          Loading commercial invoices...
        </div>
      ) : error ? (
        <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--rose-text)' }}>
          <p>{error}</p>
          <Button variant="secondary" onClick={loadData} style={{ marginTop: '12px' }}>
            Retry
          </Button>
        </div>
      ) : filteredInvoices.length === 0 ? (
        <div style={{ marginTop: '32px' }}>
          <EmptyState message="No commercial invoices found." />
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '16px' }}>
            <Button variant="secondary" onClick={() => setCreateModalOpen(true)}>
              Create First Invoice
            </Button>
          </div>
        </div>
      ) : (
        <div className="collection-list">
          {filteredInvoices.map((inv) => (
            <div
              key={inv.id}
              className="collection-item"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px' }}
            >
              <div>
                <strong style={{ fontSize: '15px' }}>
                  {inv.invoice_number} · {inv.distributor_name || 'Distributor'}
                </strong>
                <div style={{ fontSize: '13px', color: 'var(--muted-text)', marginTop: '4px' }}>
                  Issued: {formatDate(inv.issue_date, lang)}
                  {inv.due_date ? ` · Due: ${formatDate(inv.due_date, lang)}` : ''}
                  {inv.order_code ? ` · Order: ${inv.order_code}` : ''}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                <div style={{ textAlign: 'right' }}>
                  <b style={{ display: 'block', fontSize: '15px', color: 'var(--heading-text)' }}>
                    {formatCurrency(Number(inv.total_amount), 'EGP', lang)}
                  </b>
                  {Number(inv.credited_amount) > 0 && (
                    <small style={{ color: 'var(--blue-text, #3b82f6)' }}>
                      Credited: {formatCurrency(Number(inv.credited_amount), 'EGP', lang)}
                    </small>
                  )}
                </div>

                <StatusPill status={inv.status.charAt(0).toUpperCase() + inv.status.slice(1).replace('_', ' ')} />

                {inv.status === 'draft' && role !== 'rep' && (
                  <Button
                    variant="primary"
                    onClick={() => handleIssueInvoice(inv.id)}
                    loading={issuingId === inv.id}
                  >
                    Issue
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {createModalOpen && (
        <CreateManualInvoiceModal
          isOpen={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          onCreated={() => {
            setCreateModalOpen(false)
            loadData()
          }}
        />
      )}
    </section>
  )
}
