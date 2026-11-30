"""
Phase 2K — OCR Invoice Automation & Telegram Schemas
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class InvoiceDocumentLineResponse(BaseModel):
    id: uuid.UUID
    line_number: int
    description: Optional[str] = None
    product_code: Optional[str] = None
    matched_product_id: Optional[uuid.UUID] = None
    matched_product_name: Optional[str] = None
    match_confidence: Optional[Decimal] = None
    batch_number: Optional[str] = None
    expiry_date: Optional[date] = None
    quantity: Optional[Decimal] = None
    unit_of_measure: Optional[str] = None
    unit_price: Optional[Decimal] = None
    discount: Decimal = Decimal("0.00")
    tax_rate: Optional[Decimal] = None
    tax_amount: Optional[Decimal] = None
    line_subtotal: Optional[Decimal] = None
    line_total: Optional[Decimal] = None
    line_confidence: Optional[Decimal] = None
    is_manually_corrected: bool = False

    class Config:
        from_attributes = True


class InvoiceDocumentLineUpdate(BaseModel):
    id: Optional[uuid.UUID] = None
    description: Optional[str] = None
    product_code: Optional[str] = None
    matched_product_id: Optional[uuid.UUID] = None
    batch_number: Optional[str] = None
    expiry_date: Optional[date] = None
    quantity: Optional[Decimal] = None
    unit_of_measure: Optional[str] = None
    unit_price: Optional[Decimal] = None
    discount: Optional[Decimal] = None
    tax_amount: Optional[Decimal] = None
    line_total: Optional[Decimal] = None


class InvoiceDocumentReviewLogResponse(BaseModel):
    id: uuid.UUID
    action: str
    field_name: Optional[str] = None
    previous_value: Optional[str] = None
    new_value: Optional[str] = None
    notes: Optional[str] = None
    actor_id: uuid.UUID
    actor_name: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class OCRProcessingJobResponse(BaseModel):
    id: uuid.UUID
    job_status: str
    ocr_engine: str
    attempt_number: int
    error_message: Optional[str] = None
    execution_time_ms: Optional[int] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class InvoiceDocumentResponse(BaseModel):
    id: uuid.UUID
    document_number: str
    original_filename: str
    file_size_bytes: int
    mime_type: str
    page_count: int
    source: str
    status: str
    extracted_invoice_number: Optional[str] = None
    extracted_invoice_date: Optional[date] = None
    extracted_due_date: Optional[date] = None
    seller_name: Optional[str] = None
    seller_tax_id: Optional[str] = None
    buyer_name: Optional[str] = None
    buyer_tax_id: Optional[str] = None
    currency: str = "EGP"
    payment_terms: Optional[str] = None
    purchase_order_ref: Optional[str] = None
    subtotal: Optional[Decimal] = None
    discount_total: Optional[Decimal] = None
    taxable_amount: Optional[Decimal] = None
    tax_amount: Optional[Decimal] = None
    additional_charges: Optional[Decimal] = None
    total_amount: Optional[Decimal] = None
    amount_paid: Optional[Decimal] = None
    remaining_balance: Optional[Decimal] = None
    distributor_id: Optional[uuid.UUID] = None
    distributor_name: Optional[str] = None
    created_draft_invoice_id: Optional[uuid.UUID] = None
    overall_confidence: Optional[Decimal] = None
    validation_errors: List[str] = []
    validation_warnings: List[str] = []
    field_confidences: Dict[str, float] = {}
    rejection_reason: Optional[str] = None
    submitted_by_id: uuid.UUID
    submitted_by_name: Optional[str] = None
    reviewed_by_id: Optional[uuid.UUID] = None
    reviewed_by_name: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class InvoiceDocumentDetailResponse(InvoiceDocumentResponse):
    raw_text: Optional[str] = None
    lines: List[InvoiceDocumentLineResponse] = []
    jobs: List[OCRProcessingJobResponse] = []
    review_logs: List[InvoiceDocumentReviewLogResponse] = []


class InvoiceDocumentReviewRequest(BaseModel):
    action: str = Field(..., description="approve, reject, correct, retry")
    rejection_reason: Optional[str] = None
    updates: Optional[Dict[str, Any]] = None


class CreateDraftInvoiceRequest(BaseModel):
    distributor_id: uuid.UUID
    order_id: uuid.UUID


class TelegramLinkTokenResponse(BaseModel):
    linking_token: str
    expires_at: datetime
    bot_username: Optional[str] = None
