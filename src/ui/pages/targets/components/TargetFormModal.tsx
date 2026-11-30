'use client'

import { useState, useEffect } from 'react'
import { Target, User, Calendar, X } from 'lucide-react'
import { Modal } from '@/ui/design-system/components/Modal'
import { Button } from '@/ui/design-system/components/Button'
import { useT } from '@/lib/i18n'
import { getSystemNow } from '@/lib/dateUtils'
import { targetsApi } from '@/lib/targets/targets-service'
import type {
  Target as TargetRecord,
  TargetType,
  ScopeType,
  PeriodType,
  TargetCreateRequest,
  TargetUpdateRequest,
} from '@/lib/targets/targets-service'

// ─── Period preset helpers ────────────────────────────────────────────────────

function getCurrentMonthRange() {
  const now = getSystemNow()
  const y = now.getFullYear(), m = now.getMonth()
  const start = `${y}-${String(m + 1).padStart(2, '0')}-01`
  const lastDay = new Date(y, m + 1, 0).getDate()
  const end = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { start, end }
}

function getCurrentQuarterRange() {
  const now = getSystemNow()
  const y = now.getFullYear(), q = Math.floor(now.getMonth() / 3)
  const sm = q * 3, em = sm + 2
  const start = `${y}-${String(sm + 1).padStart(2, '0')}-01`
  const lastDay = new Date(y, em + 1, 0).getDate()
  const end = `${y}-${String(em + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { start, end }
}

// ─── Component ────────────────────────────────────────────────────────────────

export interface TargetFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSaved: () => void
  targetToEdit?: TargetRecord | null
}

const TARGET_TYPES: { value: TargetType; labelEn: string; labelAr: string }[] = [
  { value: 'sales_value', labelEn: 'Sales Value (EGP)', labelAr: 'قيمة المبيعات (ج.م)' },
  { value: 'sales_quantity', labelEn: 'Sales Quantity (units)', labelAr: 'كمية المبيعات (وحدات)' },
  { value: 'sellout_quantity', labelEn: 'Sell-out Quantity (units)', labelAr: 'كمية بيع للعملاء (وحدات)' },
  { value: 'visit_count', labelEn: 'Doctor Visits (count)', labelAr: 'زيارات الأطباء (عدد)' },
  { value: 'sample_quantity', labelEn: 'Sample Distribution (units)', labelAr: 'توزيع العينات (وحدات)' },
  { value: 'collection_value', labelEn: 'Cash Collection (EGP)', labelAr: 'تحصيل نقدي (ج.م)' },
]

const SCOPE_TYPES: { value: ScopeType; labelEn: string; labelAr: string }[] = [
  { value: 'company', labelEn: 'Company-wide', labelAr: 'الشركة كاملة' },
  { value: 'business_unit', labelEn: 'Business Unit', labelAr: 'وحدة أعمال' },
  { value: 'territory', labelEn: 'Territory', labelAr: 'المنطقة' },
  { value: 'flm_team', labelEn: 'FLM Team', labelAr: 'فريق مدير الخط الأول' },
  { value: 'rep', labelEn: 'Sales Rep', labelAr: 'مندوب مبيعات' },
  { value: 'distributor', labelEn: 'Distributor', labelAr: 'موزع' },
]

const PERIOD_TYPES: { value: PeriodType; labelEn: string; labelAr: string }[] = [
  { value: 'monthly', labelEn: 'Monthly', labelAr: 'شهري' },
  { value: 'quarterly', labelEn: 'Quarterly', labelAr: 'ربع سنوي' },
  { value: 'yearly', labelEn: 'Yearly', labelAr: 'سنوي' },
  { value: 'custom', labelEn: 'Custom', labelAr: 'مخصص' },
]

const inputStyle: React.CSSProperties = {
  width: '100%',
  height: '40px',
  padding: '0 12px',
  borderRadius: '10px',
  border: '1px solid var(--border-input, #cbd5e1)',
  background: 'var(--card-bg, #ffffff)',
  color: 'var(--heading-text)',
  fontSize: '13.5px',
  boxSizing: 'border-box',
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '12.5px',
  fontWeight: 600,
  color: 'var(--heading-text)',
  marginBottom: '6px',
}

export function TargetFormModal({ isOpen, onClose, onSaved, targetToEdit }: TargetFormModalProps) {
  const { lang } = useT()
  const isEditing = Boolean(targetToEdit)

  const [name, setName] = useState('')
  const [nameAr, setNameAr] = useState('')
  const [targetType, setTargetType] = useState<TargetType>('sales_value')
  const [scopeType, setScopeType] = useState<ScopeType>('rep')
  const [scopeId, setScopeId] = useState('')
  const [periodType, setPeriodType] = useState<PeriodType>('monthly')
  const curMonth = getCurrentMonthRange()
  const [startDate, setStartDate] = useState(curMonth.start)
  const [endDate, setEndDate] = useState(curMonth.end)
  const [targetValue, setTargetValue] = useState('100000')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    if (targetToEdit) {
      setName(targetToEdit.name)
      setNameAr(targetToEdit.name_ar || '')
      setTargetType(targetToEdit.target_type)
      setScopeType(targetToEdit.scope_type)
      setScopeId(targetToEdit.scope_id || '')
      setPeriodType(targetToEdit.period_type)
      setStartDate(targetToEdit.period_start.slice(0, 10))
      setEndDate(targetToEdit.period_end.slice(0, 10))
      setTargetValue(targetToEdit.target_value)
      setNotes(targetToEdit.notes || '')
    } else {
      const { start, end } = getCurrentMonthRange()
      setName('')
      setNameAr('')
      setTargetType('sales_value')
      setScopeType('rep')
      setScopeId('')
      setPeriodType('monthly')
      setStartDate(start)
      setEndDate(end)
      setTargetValue('100000')
      setNotes('')
    }
    setError(null)
  }, [isOpen, targetToEdit])

  // Auto-fill dates on period type change
  const handlePeriodTypeChange = (pt: PeriodType) => {
    setPeriodType(pt)
    if (pt === 'monthly') {
      const { start, end } = getCurrentMonthRange()
      setStartDate(start)
      setEndDate(end)
    } else if (pt === 'quarterly') {
      const { start, end } = getCurrentQuarterRange()
      setStartDate(start)
      setEndDate(end)
    } else if (pt === 'yearly') {
      const y = getSystemNow().getFullYear()
      setStartDate(`${y}-01-01`)
      setEndDate(`${y}-12-31`)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!name.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال اسم المستهدف' : 'Target name is required.')
      return
    }

    const val = parseFloat(targetValue)
    if (isNaN(val) || val <= 0) {
      setError(lang === 'ar' ? 'يرجى إدخال قيمة صالحة أكبر من صفر' : 'Target value must be greater than zero.')
      return
    }

    if (new Date(endDate) <= new Date(startDate)) {
      setError(lang === 'ar' ? 'تاريخ الانتهاء يجب أن يكون بعد تاريخ البدء' : 'End date must be after start date.')
      return
    }

    if (scopeType !== 'company' && !scopeId.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال معرف النطاق (scope_id)' : 'Scope ID is required for non-company scopes.')
      return
    }

    setSaving(true)
    try {
      if (isEditing && targetToEdit) {
        const payload: TargetUpdateRequest = {
          name: name.trim(),
          name_ar: nameAr.trim() || undefined,
          scope_type: scopeType,
          scope_id: scopeType !== 'company' ? scopeId.trim() : undefined,
          period_type: periodType,
          period_start: new Date(startDate).toISOString(),
          period_end: new Date(endDate + 'T23:59:59').toISOString(),
          target_value: val,
          notes: notes.trim() || undefined,
        }
        await targetsApi.updateTarget(targetToEdit.id, payload)
      } else {
        const payload: TargetCreateRequest = {
          name: name.trim(),
          name_ar: nameAr.trim() || undefined,
          target_type: targetType,
          scope_type: scopeType,
          scope_id: scopeType !== 'company' ? scopeId.trim() : undefined,
          period_type: periodType,
          period_start: new Date(startDate).toISOString(),
          period_end: new Date(endDate + 'T23:59:59').toISOString(),
          target_value: val,
          notes: notes.trim() || undefined,
        }
        await targetsApi.createTarget(payload)
      }
      onSaved()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div style={{ padding: '24px', maxWidth: '540px', width: '100%' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: 'var(--heading-text)' }}>
              {isEditing
                ? (lang === 'ar' ? 'تعديل المستهدف' : 'Edit Target')
                : (lang === 'ar' ? 'إنشاء مستهدف جديد' : 'Create New Target')}
            </h2>
            <p style={{ fontSize: '12.5px', color: 'var(--muted-text)', margin: '4px 0 0' }}>
              {lang === 'ar'
                ? 'جميع البيانات محسوبة من سجلات PostgreSQL الفعلية'
                : 'All achievement data calculated from real PostgreSQL records'}
            </p>
          </div>
          <button type="button" onClick={onClose} style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--muted-text)' }}>
            <X size={18} />
          </button>
        </div>

        {error && (
          <div style={{ padding: '10px 14px', borderRadius: '10px', background: 'rgba(225,29,72,0.1)', border: '1px solid rgba(225,29,72,0.25)', color: 'var(--rose,#e11d48)', fontSize: '12.5px', marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Name */}
          <div>
            <label style={labelStyle}>{lang === 'ar' ? 'اسم المستهدف' : 'Target Name'} <span style={{ color: 'var(--rose)' }}>*</span></label>
            <input type="text" required value={name} onChange={e => setName(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: مستهدف الربع الرابع' : 'e.g. Q4 Cardiology Target'}
              style={inputStyle} />
          </div>

          {/* Arabic Name */}
          <div>
            <label style={labelStyle}>{lang === 'ar' ? 'الاسم بالعربية (اختياري)' : 'Arabic Name (optional)'}</label>
            <input type="text" value={nameAr} onChange={e => setNameAr(e.target.value)}
              placeholder="مثال: مستهدف مبيعات القسطرة"
              style={inputStyle} />
          </div>

          {/* Target Type */}
          <div>
            <label style={labelStyle}>{lang === 'ar' ? 'نوع المستهدف' : 'Target Type'} <span style={{ color: 'var(--rose)' }}>*</span></label>
            <select value={targetType} onChange={e => setTargetType(e.target.value as TargetType)} style={inputStyle}>
              {TARGET_TYPES.map(tt => (
                <option key={tt.value} value={tt.value}>
                  {lang === 'ar' ? tt.labelAr : tt.labelEn}
                </option>
              ))}
            </select>
          </div>

          {/* Scope Type + Scope ID */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={labelStyle}>{lang === 'ar' ? 'نطاق المستهدف' : 'Scope'} <span style={{ color: 'var(--rose)' }}>*</span></label>
              <select value={scopeType} onChange={e => setScopeType(e.target.value as ScopeType)} style={inputStyle}>
                {SCOPE_TYPES.map(st => (
                  <option key={st.value} value={st.value}>
                    {lang === 'ar' ? st.labelAr : st.labelEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={labelStyle}>
                {lang === 'ar' ? 'معرف النطاق (UUID/نص)' : 'Scope ID (UUID or text)'}
                {scopeType === 'company' && <span style={{ color: 'var(--muted-text)', fontWeight: 400 }}> ({lang === 'ar' ? 'غير مطلوب' : 'not required'})</span>}
              </label>
              <input type="text" value={scopeId} onChange={e => setScopeId(e.target.value)}
                disabled={scopeType === 'company'}
                placeholder={scopeType === 'business_unit' ? 'e.g. Cardiology' : 'paste UUID'}
                style={{ ...inputStyle, opacity: scopeType === 'company' ? 0.5 : 1 }} />
            </div>
          </div>

          {/* Period Type */}
          <div>
            <label style={labelStyle}>{lang === 'ar' ? 'نوع الفترة' : 'Period Type'}</label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {PERIOD_TYPES.map(pt => (
                <label
                  key={pt.value}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: periodType === pt.value ? '1.5px solid var(--sky,#0284c7)' : '1px solid var(--border-card,#e2e8f0)',
                    background: periodType === pt.value ? 'rgba(2,132,199,0.07)' : 'var(--card-bg,#fff)',
                    cursor: 'pointer',
                    fontSize: '12.5px',
                    fontWeight: periodType === pt.value ? 700 : 500,
                    color: periodType === pt.value ? 'var(--sky,#0284c7)' : 'var(--heading-text)',
                  }}
                >
                  <input type="radio" name="period_type" checked={periodType === pt.value}
                    onChange={() => handlePeriodTypeChange(pt.value)} style={{ display: 'none' }} />
                  {lang === 'ar' ? pt.labelAr : pt.labelEn}
                </label>
              ))}
            </div>
          </div>

          {/* Date Range */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={labelStyle}>{lang === 'ar' ? 'تاريخ البدء' : 'Start Date'} <span style={{ color: 'var(--rose)' }}>*</span></label>
              <input type="date" required value={startDate} onChange={e => setStartDate(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>{lang === 'ar' ? 'تاريخ الانتهاء' : 'End Date'} <span style={{ color: 'var(--rose)' }}>*</span></label>
              <input type="date" required value={endDate} onChange={e => setEndDate(e.target.value)} style={inputStyle} />
            </div>
          </div>

          {/* Target Value */}
          <div>
            <label style={labelStyle}>
              {lang === 'ar' ? 'قيمة المستهدف' : 'Target Value'}
              <span style={{ color: 'var(--muted-text)', fontWeight: 400 }}>
                {' '}({targetType === 'sales_value' || targetType === 'collection_value' ? 'EGP' : lang === 'ar' ? 'وحدات/عدد' : 'units/count'})
              </span>
              <span style={{ color: 'var(--rose)' }}>*</span>
            </label>
            <input type="number" min="1" step="any" required value={targetValue} onChange={e => setTargetValue(e.target.value)}
              style={{ ...inputStyle, fontWeight: 700, border: '1.5px solid var(--sky,#0284c7)' }} />
          </div>

          {/* Notes */}
          <div>
            <label style={labelStyle}>{lang === 'ar' ? 'ملاحظات (اختياري)' : 'Notes (optional)'}</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)}
              rows={2}
              style={{ ...inputStyle, height: 'auto', padding: '8px 12px', resize: 'vertical' }} />
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '6px' }}>
            <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button variant="primary" type="submit" disabled={saving}>
              {saving
                ? (lang === 'ar' ? 'جارٍ الحفظ...' : 'Saving...')
                : isEditing
                  ? (lang === 'ar' ? 'حفظ التعديلات' : 'Save Changes')
                  : (lang === 'ar' ? 'إنشاء المستهدف' : 'Create Target')}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
