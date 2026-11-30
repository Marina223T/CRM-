import { useRef, useState } from 'react'
import { Upload, X, FileText, AlertCircle, CheckCircle } from 'lucide-react'
import { Button } from '@/ui/design-system/components/Button'
import { ocrApi } from '@/lib/ocr/ocr-service'

interface OcrUploadModalProps {
  isOpen: boolean
  onClose: () => void
  onUploaded: (docId: string) => void
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'application/pdf']
const MAX_SIZE_MB = 20

export function OcrUploadModal({ isOpen, onClose, onUploaded }: OcrUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  if (!isOpen) return null

  const reset = () => {
    setSelectedFile(null)
    setError(null)
    setSuccess(false)
    setUploading(false)
  }

  const handleClose = () => {
    reset()
    onClose()
  }

  const validateFile = (file: File): string | null => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      return `Unsupported file type "${file.type}". Accepted: JPEG, PNG, PDF.`
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      return `File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum: ${MAX_SIZE_MB} MB.`
    }
    return null
  }

  const selectFile = (file: File) => {
    setError(null)
    setSuccess(false)
    const err = validateFile(file)
    if (err) {
      setError(err)
      setSelectedFile(null)
    } else {
      setSelectedFile(file)
    }
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) selectFile(file)
  }

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) selectFile(file)
    // Reset input so the same file can be re-selected
    e.target.value = ''
  }

  const handleUpload = async () => {
    if (!selectedFile) return
    setUploading(true)
    setError(null)
    try {
      const doc = await ocrApi.uploadDocument(selectedFile)
      setSuccess(true)
      setTimeout(() => {
        reset()
        onClose()
        onUploaded(doc.id)
      }, 1200)
    } catch (err: any) {
      setError(err?.message || 'Upload failed. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  }

  const getFileIcon = (type: string) => {
    if (type === 'application/pdf') return '📄'
    return '🖼️'
  }

  return (
    <>
      {/* Backdrop */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.5)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
        }}
        onClick={handleClose}
      />
      {/* Modal */}
      <div
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 1001,
          width: '100%',
          maxWidth: '480px',
          background: 'var(--surface-raised)',
          borderRadius: '16px',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '20px 24px 16px',
            borderBottom: '1px solid var(--border-soft)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Upload size={20} style={{ color: 'var(--navy, #1B3554)' }} />
            <strong style={{ fontSize: '16px', color: 'var(--heading-text)' }}>
              Upload Invoice Document
            </strong>
          </div>
          <button
            onClick={handleClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--muted-text)',
              padding: '4px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '24px' }}>
          {/* Drop Zone */}
          <div
            onDrop={handleDrop}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: `2px dashed ${dragOver ? 'var(--navy, #1B3554)' : 'var(--border-soft)'}`,
              borderRadius: '12px',
              padding: '36px 24px',
              textAlign: 'center',
              cursor: 'pointer',
              background: dragOver ? 'rgba(27,53,84,0.06)' : 'var(--surface)',
              transition: 'all 0.15s ease',
            }}
          >
            <Upload
              size={32}
              style={{
                color: dragOver ? 'var(--navy, #1B3554)' : 'var(--muted-text)',
                margin: '0 auto 12px',
              }}
            />
            <p style={{ color: 'var(--heading-text)', fontSize: '14px', fontWeight: 600, margin: '0 0 4px' }}>
              {dragOver ? 'Drop the file here' : 'Drag & drop or click to browse'}
            </p>
            <p style={{ color: 'var(--muted-text)', fontSize: '12px', margin: 0 }}>
              Accepts JPEG, PNG, PDF · Max {MAX_SIZE_MB} MB
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.pdf"
            style={{ display: 'none' }}
            onChange={handleFileInput}
          />

          {/* Selected file preview */}
          {selectedFile && !success && (
            <div
              style={{
                marginTop: '16px',
                padding: '12px 16px',
                background: 'var(--surface)',
                border: '1px solid var(--border-soft)',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <span style={{ fontSize: '24px' }}>{getFileIcon(selectedFile.type)}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: '13px', fontWeight: 600, color: 'var(--heading-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedFile.name}
                </p>
                <p style={{ margin: '2px 0 0', fontSize: '11px', color: 'var(--muted-text)' }}>
                  {formatBytes(selectedFile.size)}
                </p>
              </div>
              <button
                onClick={() => setSelectedFile(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted-text)', padding: '4px', borderRadius: '4px', display: 'flex' }}
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Success */}
          {success && (
            <div
              style={{
                marginTop: '16px',
                padding: '12px 16px',
                background: 'rgba(16,185,129,0.1)',
                border: '1px solid var(--emerald, #10b981)',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                color: 'var(--emerald, #10b981)',
              }}
            >
              <CheckCircle size={18} />
              <span style={{ fontSize: '13px', fontWeight: 600 }}>
                Document uploaded — OCR processing queued.
              </span>
            </div>
          )}

          {/* Error */}
          {error && (
            <div
              style={{
                marginTop: '16px',
                padding: '12px 16px',
                background: 'rgba(239,68,68,0.08)',
                border: '1px solid var(--rose-text, #ef4444)',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                color: 'var(--rose-text, #ef4444)',
              }}
            >
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span style={{ fontSize: '13px' }}>{error}</span>
            </div>
          )}

          {/* Info note */}
          <div
            style={{
              marginTop: '16px',
              padding: '10px 14px',
              background: 'rgba(59,130,246,0.07)',
              borderRadius: '8px',
              fontSize: '12px',
              color: 'var(--muted-text)',
              lineHeight: 1.5,
            }}
          >
            <FileText size={13} style={{ display: 'inline', marginRight: '5px', verticalAlign: 'middle' }} />
            Uploaded documents are stored securely and processed for OCR extraction.
            Extracted data requires human review and approval before any invoice is created.
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '0 24px 20px',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '10px',
          }}
        >
          <Button variant="secondary" onClick={handleClose} disabled={uploading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleUpload}
            disabled={!selectedFile || uploading || success}
            loading={uploading}
          >
            <Upload size={15} data-icon="inline-start" />
            {uploading ? 'Uploading…' : 'Upload for OCR'}
          </Button>
        </div>
      </div>
    </>
  )
}
