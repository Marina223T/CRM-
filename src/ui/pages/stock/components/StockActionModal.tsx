import { useState, useMemo, useEffect } from 'react'
import { X, Check, AlertCircle, ArrowDownLeft, Sliders, Send, RefreshCw } from 'lucide-react'
import { Button } from '@/ui/design-system/components/Button'
import { useT } from '@/lib/i18n'
import { inventoryClient, warehouseClient, type WarehouseItem } from '@/lib/inventory/inventory-service'
import { productService, type ProductItem } from '@/lib/products/product-service'

export type StockActionType = 'receive' | 'adjustment' | 'transfer'

export interface StockActionModalProps {
  actionType: StockActionType | null
  onClose: () => void
  onSuccess: (message: string) => void
  role?: string
  currentUserName?: string
}

export function StockActionModal({
  actionType,
  onClose,
  onSuccess,
  role = 'admin',
  currentUserName = 'Alex Morgan',
}: StockActionModalProps) {
  const { t } = useT()

  const [products, setProducts] = useState<ProductItem[]>([])
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([])
  const [selectedProductId, setSelectedProductId] = useState<string>('')
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('')
  const [destinationWarehouseId, setDestinationWarehouseId] = useState<string>('')

  const [batchNo, setBatchNo] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [qty, setQty] = useState<number>(100)
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Load products and warehouses from real PostgreSQL backend
  useEffect(() => {
    let isMounted = true
    async function loadData() {
      try {
        const [prodRes, whRes] = await Promise.all([
          productService.fetchProducts({ activeOnly: true, pageSize: 100 }),
          warehouseClient.list({ activeOnly: true, pageSize: 100 }),
        ])
        if (isMounted) {
          setProducts(prodRes.items)
          setWarehouses(whRes.items)
          if (prodRes.items.length > 0) setSelectedProductId(prodRes.items[0].id)
          if (whRes.items.length > 0) {
            setSelectedWarehouseId(whRes.items[0].id)
            if (whRes.items.length > 1) {
              setDestinationWarehouseId(whRes.items[1].id)
            }
          }
        }
      } catch (err: any) {
        console.error('Failed to load products/warehouses', err)
      }
    }
    if (actionType) {
      loadData()
    }
    return () => {
      isMounted = false
    }
  }, [actionType])

  if (!actionType) return null

  const selectedProduct = products.find((p) => p.id === selectedProductId)

  const handleExecute = async () => {
    if (saving) return
    setSaving(true)
    setErrorMsg(null)

    try {
      if (qty <= 0 && actionType !== 'adjustment') {
        setErrorMsg('Quantity must be greater than zero')
        setSaving(false)
        return
      }

      if (!selectedProductId) {
        setErrorMsg('Please select a valid product')
        setSaving(false)
        return
      }

      // 1. RECEIVE STOCK
      if (actionType === 'receive') {
        if (!selectedWarehouseId) {
          setErrorMsg('Please select a destination warehouse')
          setSaving(false)
          return
        }
        if (!batchNo.trim()) {
          setErrorMsg('Batch number is required')
          setSaving(false)
          return
        }
        if (!expiryDate) {
          setErrorMsg('Expiry date is required')
          setSaving(false)
          return
        }

        await inventoryClient.receiveStock({
          productId: selectedProductId,
          destinationWarehouseId: selectedWarehouseId,
          quantity: qty,
          batchNumber: batchNo.trim().toUpperCase(),
          expiryDate: expiryDate,
          reason: reason.trim() || 'Warehouse stock receipt',
          notes: notes.trim() || undefined,
        })

        onSuccess(`Successfully received ${qty} units of ${selectedProduct?.name || 'product'}`)
        onClose()
        return
      }

      // 2. ADJUSTMENT (Admin only)
      if (actionType === 'adjustment') {
        if (role !== 'admin') {
          setErrorMsg('Only administrators can adjust inventory')
          setSaving(false)
          return
        }
        if (!selectedWarehouseId) {
          setErrorMsg('Please select a warehouse')
          setSaving(false)
          return
        }
        if (!reason.trim()) {
          setErrorMsg('Reason is required for inventory adjustment')
          setSaving(false)
          return
        }

        await inventoryClient.adjustStock({
          productId: selectedProductId,
          warehouseId: selectedWarehouseId,
          newQuantity: qty,
          reason: reason.trim(),
          notes: notes.trim() || undefined,
        })

        onSuccess(`Successfully adjusted stock for ${selectedProduct?.name || 'product'} to ${qty} units`)
        onClose()
        return
      }

      // 3. WAREHOUSE TRANSFER
      if (actionType === 'transfer') {
        if (!selectedWarehouseId || !destinationWarehouseId) {
          setErrorMsg('Both source and destination warehouses are required')
          setSaving(false)
          return
        }
        if (selectedWarehouseId === destinationWarehouseId) {
          setErrorMsg('Source and destination warehouses cannot be the same')
          setSaving(false)
          return
        }

        await inventoryClient.createTransfer({
          sourceWarehouseId: selectedWarehouseId,
          destinationWarehouseId: destinationWarehouseId,
          productId: selectedProductId,
          quantity: qty,
          reason: reason.trim() || 'Warehouse transfer',
          notes: notes.trim() || undefined,
        })

        onSuccess(`Successfully initiated transfer of ${qty} units of ${selectedProduct?.name || 'product'}`)
        onClose()
        return
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Operation failed')
    } finally {
      setSaving(false)
    }
  }

  const title =
    actionType === 'receive'
      ? 'Receive Stock'
      : actionType === 'adjustment'
      ? 'Adjust Stock'
      : 'Warehouse Transfer'

  const subtitle =
    actionType === 'receive'
      ? 'Record physical inventory arrival into warehouse'
      : actionType === 'adjustment'
      ? 'Reconcile ledger with counted physical quantity'
      : 'Transfer stock between fulfillment hubs'

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div
        className="panel"
        style={{
          width: '100%',
          maxWidth: '520px',
          borderRadius: '16px',
          boxShadow: 'var(--shadow-xl)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '90vh',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid var(--border-soft)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: 'var(--surface-raised)',
          }}
        >
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: 'var(--heading-text)' }}>
              {title}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--muted-text)' }}>
              {subtitle}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={saving}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--muted-text)',
              padding: '6px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {errorMsg && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 14px',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                borderRadius: '8px',
                color: 'var(--rose-text, #ef4444)',
                fontSize: '13px',
              }}
            >
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Product selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600 }}>Product</label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              disabled={saving}
              className="input-select"
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-soft)',
                backgroundColor: 'var(--surface)',
                color: 'var(--body-text)',
              }}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
          </div>

          {/* Warehouse selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600 }}>
              {actionType === 'receive'
                ? 'Destination Warehouse'
                : actionType === 'transfer'
                ? 'Source Warehouse'
                : 'Warehouse'}
            </label>
            <select
              value={selectedWarehouseId}
              onChange={(e) => setSelectedWarehouseId(e.target.value)}
              disabled={saving}
              className="input-select"
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-soft)',
                backgroundColor: 'var(--surface)',
                color: 'var(--body-text)',
              }}
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </div>

          {/* Transfer Destination Warehouse */}
          {actionType === 'transfer' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '13px', fontWeight: 600 }}>Destination Warehouse</label>
              <select
                value={destinationWarehouseId}
                onChange={(e) => setDestinationWarehouseId(e.target.value)}
                disabled={saving}
                className="input-select"
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-soft)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--body-text)',
                }}
              >
                {warehouses
                  .filter((w) => w.id !== selectedWarehouseId)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </option>
                  ))}
              </select>
            </div>
          )}

          {/* Batch & Expiry for receipts */}
          {actionType === 'receive' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: 600 }}>Batch Number</label>
                <input
                  type="text"
                  placeholder="e.g. BV-2026-01"
                  value={batchNo}
                  onChange={(e) => setBatchNo(e.target.value)}
                  disabled={saving}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-soft)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--body-text)',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: 600 }}>Expiry Date</label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  disabled={saving}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-soft)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--body-text)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Quantity */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600 }}>
              {actionType === 'adjustment' ? 'New Target Balance Quantity' : 'Quantity'}
            </label>
            <input
              type="number"
              min={actionType === 'adjustment' ? '0' : '1'}
              step="1"
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
              disabled={saving}
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-soft)',
                backgroundColor: 'var(--surface)',
                color: 'var(--body-text)',
              }}
            />
          </div>

          {/* Reason */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600 }}>
              Reason {actionType === 'adjustment' && <span style={{ color: 'var(--rose)' }}>*</span>}
            </label>
            <input
              type="text"
              placeholder={
                actionType === 'adjustment'
                  ? 'e.g. Annual inventory reconciliation count'
                  : 'Optional note or reference'
              }
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={saving}
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-soft)',
                backgroundColor: 'var(--surface)',
                color: 'var(--body-text)',
              }}
            />
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid var(--border-soft)',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '12px',
            backgroundColor: 'var(--surface-raised)',
          }}
        >
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleExecute} disabled={saving}>
            {saving ? (
              <>
                <RefreshCw size={14} className="animate-spin" /> Processing...
              </>
            ) : (
              title
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
