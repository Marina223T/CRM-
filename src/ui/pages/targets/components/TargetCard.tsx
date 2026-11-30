'use client'

import {
  Calendar,
  Clock,
  Edit2,
  Archive,
  User,
  CheckCircle2,
  TrendingUp,
  Target as TargetIcon,
  Package,
  ShoppingCart,
  Eye,
  Gift,
  Banknote,
} from 'lucide-react'
import { useT } from '@/lib/i18n'
import { formatDate } from '@/lib/format'
import type { Target, TargetType } from '@/lib/targets/targets-service'

function formatValue(value: string | null | undefined, targetType: TargetType, lang: string): string {
  if (value === null || value === undefined) return '—'
  const num = parseFloat(value)
  if (isNaN(num)) return '—'

  if (targetType === 'sales_value' || targetType === 'collection_value') {
    return new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-EG', {
      style: 'currency',
      currency: 'EGP',
      maximumFractionDigits: 0,
    }).format(num)
  }
  if (targetType === 'visit_count') {
    return `${Math.round(num).toLocaleString()} ${lang === 'ar' ? 'زيارة' : 'visits'}`
  }
  if (targetType === 'sales_quantity') {
    return `${Math.round(num).toLocaleString()} ${lang === 'ar' ? 'وحدة' : 'units'}`
  }
  if (targetType === 'sellout_quantity') {
    return `${Math.round(num).toLocaleString()} ${lang === 'ar' ? 'وحدة' : 'units'}`
  }
  if (targetType === 'sample_quantity') {
    return `${Math.round(num).toLocaleString()} ${lang === 'ar' ? 'عينة' : 'samples'}`
  }
  return num.toLocaleString()
}

function targetTypeIcon(tt: TargetType) {
  switch (tt) {
    case 'sales_value': return <TrendingUp size={13} />
    case 'sales_quantity': return <Package size={13} />
    case 'sellout_quantity': return <ShoppingCart size={13} />
    case 'visit_count': return <Eye size={13} />
    case 'sample_quantity': return <Gift size={13} />
    case 'collection_value': return <Banknote size={13} />
    default: return <TargetIcon size={13} />
  }
}

function targetTypeLabel(tt: TargetType, lang: string): string {
  const labels: Record<TargetType, { en: string; ar: string }> = {
    sales_value: { en: 'Sales Value', ar: 'قيمة المبيعات' },
    sales_quantity: { en: 'Sales Qty', ar: 'كمية البيع' },
    sellout_quantity: { en: 'Sell-out Qty', ar: 'كمية البيع للعملاء' },
    visit_count: { en: 'Doctor Visits', ar: 'زيارات الأطباء' },
    sample_quantity: { en: 'Samples', ar: 'العينات' },
    collection_value: { en: 'Collection', ar: 'التحصيل' },
  }
  const label = labels[tt]
  return lang === 'ar' ? label.ar : label.en
}

function periodLabel(pt: string, lang: string): string {
  const map: Record<string, { en: string; ar: string }> = {
    monthly: { en: 'Monthly', ar: 'شهري' },
    quarterly: { en: 'Quarterly', ar: 'ربع سنوي' },
    yearly: { en: 'Yearly', ar: 'سنوي' },
    custom: { en: 'Custom', ar: 'مخصص' },
  }
  return lang === 'ar' ? (map[pt]?.ar ?? pt) : (map[pt]?.en ?? pt)
}

export interface TargetCardProps {
  target: Target
  onEdit: (target: Target) => void
  onArchive: (target: Target) => void
  canManage?: boolean
}

export function TargetCard({ target, onEdit, onArchive, canManage = false }: TargetCardProps) {
  const { lang } = useT()

  const displayName = lang === 'ar' && target.name_ar ? target.name_ar : target.name
  const achievedPct = target.achievement_pct ? parseFloat(target.achievement_pct) : 0
  const percentCapped = Math.min(100, achievedPct)
  const isAchieved = achievedPct >= 100

  const barColor = isAchieved
    ? 'var(--emerald, #10b981)'
    : achievedPct >= 60
      ? 'var(--sky, #0284c7)'
      : 'var(--amber, #f59e0b)'

  const now = new Date()
  const end = new Date(target.period_end)
  const daysLeft = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))

  return (
    <div
      style={{
        padding: '20px',
        borderRadius: '18px',
        background: 'var(--card-bg, #ffffff)',
        border: isAchieved
          ? '1.5px solid var(--emerald, #10b981)'
          : '1px solid var(--border-card, #e2e8f0)',
        boxShadow: 'var(--card-shadow, 0 4px 16px rgba(0,0,0,0.04))',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        transition: 'transform 0.15s ease, box-shadow 0.15s ease',
      }}
    >
      {/* Top Row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '15px', color: 'var(--heading-text)', wordBreak: 'break-word' }}>
              {displayName}
            </strong>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '6px',
                background: 'rgba(2, 132, 199, 0.12)',
                color: 'var(--sky, #0284c7)',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              {targetTypeIcon(target.target_type)}
              {targetTypeLabel(target.target_type, lang)}
            </span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '6px',
                background: 'rgba(124, 58, 237, 0.1)',
                color: 'var(--purple-text, #7c3aed)',
              }}
            >
              {periodLabel(target.period_type, lang)}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--muted-text)', fontSize: '12px', marginTop: '4px' }}>
            <User size={12} />
            <span>{target.scope_name || target.scope_id || (lang === 'ar' ? 'الشركة' : 'Company-wide')}</span>
            {target.product_name && (
              <>
                <span>·</span>
                <Package size={12} />
                <span>{target.product_name}</span>
              </>
            )}
          </div>
        </div>

        {canManage && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => onEdit(target)}
              title={lang === 'ar' ? 'تعديل' : 'Edit'}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: '1px solid var(--border-soft, #e2e8f0)',
                background: 'var(--surface-raised, #f8fafc)',
                color: 'var(--muted-text)',
                cursor: 'pointer',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Edit2 size={14} />
            </button>
            <button
              type="button"
              onClick={() => onArchive(target)}
              title={lang === 'ar' ? 'أرشفة' : 'Archive'}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: '1px solid rgba(225, 29, 72, 0.2)',
                background: 'rgba(225, 29, 72, 0.05)',
                color: 'var(--rose, #e11d48)',
                cursor: 'pointer',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Archive size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Date range & days left */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', color: 'var(--muted-text)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Calendar size={12} />
          <span>
            {formatDate(target.period_start, lang)} — {formatDate(target.period_end, lang)}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <Clock size={12} style={{ color: isAchieved ? 'var(--emerald)' : 'var(--muted-text)' }} />
          <span style={{ fontWeight: 600, color: isAchieved ? 'var(--emerald, #10b981)' : 'var(--muted-text)' }}>
            {isAchieved
              ? (lang === 'ar' ? 'تم التحقيق!' : 'Achieved!')
              : daysLeft > 0
                ? (lang === 'ar' ? `متبقي ${daysLeft} يوم` : `${daysLeft}d left`)
                : (lang === 'ar' ? 'انتهت الفترة' : 'Period ended')}
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px' }}>
          <span style={{ color: 'var(--muted-text)', fontSize: '12px' }}>
            {lang === 'ar' ? 'نسبة الإنجاز:' : 'Achievement:'}
          </span>
          <strong style={{ fontSize: '16px', fontWeight: 800, color: barColor }}>
            {target.achievement_pct ? `${parseFloat(target.achievement_pct).toFixed(1)}%` : '—'}
          </strong>
        </div>
        <div
          style={{
            width: '100%',
            height: '10px',
            borderRadius: '99px',
            background: 'var(--surface-raised, #e2e8f0)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${percentCapped}%`,
              height: '100%',
              borderRadius: '99px',
              background: barColor,
              transition: 'width 0.4s ease',
            }}
          />
        </div>
      </div>

      {/* Numbers breakdown */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: '8px',
          padding: '12px',
          borderRadius: '12px',
          background: 'var(--surface-raised, #f8fafc)',
          border: '1px solid var(--border-soft, #f1f5f9)',
          fontSize: '12px',
        }}
      >
        <div>
          <span style={{ color: 'var(--muted-text)', display: 'block', fontSize: '11px', marginBottom: '2px' }}>
            {lang === 'ar' ? 'المستهدف' : 'Target'}
          </span>
          <strong style={{ color: 'var(--heading-text)', fontSize: '13px' }}>
            {formatValue(target.target_value, target.target_type, lang)}
          </strong>
        </div>
        <div>
          <span style={{ color: 'var(--muted-text)', display: 'block', fontSize: '11px', marginBottom: '2px' }}>
            {lang === 'ar' ? 'المتحقق' : 'Achieved'}
          </span>
          <strong style={{ color: barColor, fontSize: '13px' }}>
            {target.achieved_value !== null
              ? formatValue(target.achieved_value, target.target_type, lang)
              : '—'}
          </strong>
        </div>
      </div>
    </div>
  )
}
