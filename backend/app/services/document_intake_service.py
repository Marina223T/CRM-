"""
Phase 2K — Invoice Document Intake, Storage & Review Service

Handles:
- Safe file validation (mime types, magic bytes, file traversal protection, size limits)
- Secure local storage outside web directories
- Background/synchronous OCR execution and processing jobs
- Human review, correction, approval, and rejection workflows
- Audit logging of all decisions and corrections
- Optional explicit conversion of approved documents into Draft Invoices
"""

from __future__ import annotations

import hashlib
import logging
import os
import re
import time
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.invoice import Invoice
from app.models.ocr_document import (
    InvoiceDocument,
    InvoiceDocumentLine,
    InvoiceDocumentReviewLog,
    OCRProcessingJob,
)
from app.models.sell_in import SellInOrder
from app.models.user import User
from app.services.document_validation_service import DocumentValidationService
from app.services.ocr_engine import ExtractedInvoiceData, OCREngine

logger = logging.getLogger("navigen.document_intake")

# Private storage directory outside public web root
UPLOAD_ROOT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "invoices")
)

ALLOWED_MIME_TYPES = {
    "application/pdf": [b"%PDF"],
    "image/jpeg": [b"\xff\xd8\xff"],
    "image/jpg": [b"\xff\xd8\xff"],
    "image/png": [b"\x89PNG\r\n\x1a\n"],
}

MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024  # 20 MB


class DocumentIntakeService:
    """Authoritative document intake, security validation, and review manager."""

    # ── 1. File Validation & Secure Ingestion ──────────────────────────────────

    @classmethod
    def validate_file(cls, file_bytes: bytes, filename: str, mime_type: str) -> Tuple[str, str]:
        """Validates file format, magic bytes, size, and filename security."""
        if not file_bytes:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")

        if len(file_bytes) > MAX_FILE_SIZE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File exceeds maximum allowed size of {MAX_FILE_SIZE_BYTES // (1024 * 1024)} MB.",
            )

        # Sanitize extension
        _, ext = os.path.splitext(filename)
        ext = ext.lower().strip()
        if ext not in [".pdf", ".jpg", ".jpeg", ".png"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported file extension '{ext}'. Allowed extensions: .pdf, .jpg, .jpeg, .png",
            )

        # Normalize and verify MIME type
        normalized_mime = mime_type.lower().split(";")[0].strip()
        if normalized_mime == "image/jpg":
            normalized_mime = "image/jpeg"

        if normalized_mime not in ALLOWED_MIME_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported MIME type '{mime_type}'.",
            )

        # Magic bytes content validation (client-provided MIME type is untrusted)
        signatures = ALLOWED_MIME_TYPES[normalized_mime]
        valid_signature = any(file_bytes.startswith(sig) for sig in signatures)
        if not valid_signature:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File content does not match the expected file signature/magic bytes.",
            )

        # Clean filename to prevent path traversal
        safe_filename = re.sub(r"[^A-Za-z0-9_.\-]", "_", os.path.basename(filename))
        return normalized_mime, safe_filename

    @classmethod
    def save_uploaded_document(
        cls,
        db: Session,
        file_bytes: bytes,
        filename: str,
        mime_type: str,
        user_id: uuid.UUID,
        source: str = "website",
        telegram_chat_id: Optional[int] = None,
        telegram_message_id: Optional[int] = None,
        auto_process: bool = True,
    ) -> InvoiceDocument:
        """Stores the original document securely and initializes the extraction workflow."""
        validated_mime, safe_name = cls.validate_file(file_bytes, filename, mime_type)

        # Calculate SHA-256 hash for duplicate check
        file_hash = hashlib.sha256(file_bytes).hexdigest()

        # Date-based subdirectory storage
        date_folder = datetime.now(timezone.utc).strftime("%Y%m%d")
        target_dir = os.path.join(UPLOAD_ROOT_DIR, date_folder)
        os.makedirs(target_dir, exist_ok=True)

        doc_uuid = uuid.uuid4()
        storage_filename = f"{doc_uuid}_{safe_name}"
        full_path = os.path.join(target_dir, storage_filename)

        with open(full_path, "wb") as f:
            f.write(file_bytes)

        # Generate unique document tracking number
        doc_number = f"DOC-{date_folder}-{str(doc_uuid)[:8].upper()}"

        doc = InvoiceDocument(
            id=doc_uuid,
            document_number=doc_number,
            file_path=full_path,
            original_filename=safe_name,
            file_size_bytes=len(file_bytes),
            file_hash=file_hash,
            mime_type=validated_mime,
            source=source,
            telegram_chat_id=telegram_chat_id,
            telegram_message_id=telegram_message_id,
            status="queued" if auto_process else "uploaded",
            submitted_by_id=user_id,
        )
        db.add(doc)
        db.flush()

        # Initial audit log
        cls._log_review_action(
            db=db,
            document_id=doc.id,
            action="uploaded",
            actor_id=user_id,
            notes=f"Document uploaded via {source}. File size: {len(file_bytes)} bytes.",
        )
        db.commit()

        if auto_process:
            cls.process_ocr_job(db, doc.id)
            db.refresh(doc)

        return doc

    # ── 2. Background / Synchronous OCR Processing ────────────────────────────

    @classmethod
    def process_ocr_job(cls, db: Session, document_id: uuid.UUID) -> InvoiceDocument:
        """Runs the OCR pipeline and validation on an intake document."""
        doc = db.query(InvoiceDocument).filter(InvoiceDocument.id == document_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found.")

        doc.status = "processing"
        job = OCRProcessingJob(
            document_id=doc.id,
            job_status="running",
            ocr_engine="tesseract+pypdf",
            started_at=datetime.now(timezone.utc),
        )
        db.add(job)
        db.commit()

        start_time = time.time()
        try:
            with open(doc.file_path, "rb") as f:
                file_bytes = f.read()

            extracted: ExtractedInvoiceData = OCREngine.extract_document(
                file_bytes=file_bytes,
                mime_type=doc.mime_type,
                filename=doc.original_filename,
            )

            # Update document header
            doc.extracted_invoice_number = extracted.invoice_number
            doc.extracted_invoice_date = extracted.invoice_date
            doc.extracted_due_date = extracted.due_date
            doc.seller_name = extracted.seller_name
            doc.seller_tax_id = extracted.seller_tax_id
            doc.buyer_name = extracted.buyer_name
            doc.buyer_tax_id = extracted.buyer_tax_id
            doc.currency = extracted.currency
            doc.subtotal = extracted.subtotal
            doc.discount_total = extracted.discount_total
            doc.tax_amount = extracted.tax_amount
            doc.total_amount = extracted.total_amount
            doc.overall_confidence = extracted.overall_confidence
            doc.field_confidences = extracted.field_confidences
            doc.raw_text = extracted.raw_text
            doc.page_count = extracted.page_count

            # Clear existing lines if any
            db.query(InvoiceDocumentLine).filter(InvoiceDocumentLine.document_id == doc.id).delete()

            lines_to_add: List[InvoiceDocumentLine] = []
            for item in extracted.lines:
                line_obj = InvoiceDocumentLine(
                    document_id=doc.id,
                    line_number=item.line_number,
                    description=item.description,
                    product_code=item.product_code,
                    batch_number=item.batch_number,
                    expiry_date=item.expiry_date,
                    quantity=item.quantity,
                    unit_of_measure=item.unit_of_measure,
                    unit_price=item.unit_price,
                    discount=item.discount,
                    tax_rate=item.tax_rate,
                    tax_amount=item.tax_amount,
                    line_subtotal=item.line_subtotal,
                    line_total=item.line_total,
                    line_confidence=item.confidence,
                )
                lines_to_add.append(line_obj)

            # Run Authoritative Validation & Catalog Matching
            errors, warnings = DocumentValidationService.validate_and_match(db, doc, lines_to_add)
            doc.validation_errors = errors
            doc.validation_warnings = warnings

            db.add_all(lines_to_add)

            # Determine status
            doc.status = "needs_review"

            # Finalize Job
            elapsed_ms = int((time.time() - start_time) * 1000)
            job.job_status = "completed"
            job.execution_time_ms = elapsed_ms
            job.completed_at = datetime.now(timezone.utc)

            cls._log_review_action(
                db=db,
                document_id=doc.id,
                action="extracted",
                actor_id=doc.submitted_by_id,
                notes=f"OCR extracted {len(lines_to_add)} line items with {doc.overall_confidence}% confidence in {elapsed_ms}ms.",
            )
            db.commit()

        except Exception as e:
            logger.error(f"OCR Job failed for document {doc.id}: {e}", exc_info=True)
            elapsed_ms = int((time.time() - start_time) * 1000)
            doc.status = "failed"
            job.job_status = "failed"
            job.error_message = str(e)
            job.execution_time_ms = elapsed_ms
            job.completed_at = datetime.now(timezone.utc)
            db.commit()

        return doc

    # ── 3. Human Review & Corrections Workflow ────────────────────────────────

    @classmethod
    def review_document(
        cls,
        db: Session,
        document_id: uuid.UUID,
        action: str,
        reviewer: User,
        updates: Optional[Dict[str, Any]] = None,
        rejection_reason: Optional[str] = None,
    ) -> InvoiceDocument:
        """
        Human reviewer action: approve, reject, or correct.
        Audit logs every change and strictly preserves financial isolation.
        """
        doc = db.query(InvoiceDocument).filter(InvoiceDocument.id == document_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Invoice document not found.")

        # Permissions check: Only Admin, BUM, or authorized reviewer can approve/reject
        if reviewer.role not in ["admin", "business_unit_manager", "first_line_manager", "bum", "flm"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to review invoice documents.",
            )

        if action == "approve":
            if doc.status not in ["needs_review", "extracted"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot approve document in '{doc.status}' status.",
                )
            doc.status = "approved"
            doc.reviewed_by_id = reviewer.id
            doc.reviewed_at = datetime.now(timezone.utc)
            cls._log_review_action(
                db=db,
                document_id=doc.id,
                action="approved",
                actor_id=reviewer.id,
                notes="Document extraction approved by reviewer.",
            )

        elif action == "reject":
            if not rejection_reason or not rejection_reason.strip():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Rejection reason is mandatory when rejecting a document.",
                )
            doc.status = "rejected"
            doc.rejection_reason = rejection_reason.strip()
            doc.reviewed_by_id = reviewer.id
            doc.reviewed_at = datetime.now(timezone.utc)
            cls._log_review_action(
                db=db,
                document_id=doc.id,
                action="rejected",
                actor_id=reviewer.id,
                notes=f"Document rejected: {doc.rejection_reason}",
            )

        elif action == "correct":
            if updates:
                cls._apply_corrections(db, doc, updates, reviewer)

        elif action == "retry":
            doc.status = "queued"
            cls._log_review_action(
                db=db,
                document_id=doc.id,
                action="retried",
                actor_id=reviewer.id,
                notes="OCR processing restarted by user.",
            )
            db.commit()
            return cls.process_ocr_job(db, doc.id)

        else:
            raise HTTPException(status_code=400, detail=f"Unsupported review action '{action}'.")

        db.commit()
        db.refresh(doc)
        return doc

    @classmethod
    def _apply_corrections(
        cls,
        db: Session,
        doc: InvoiceDocument,
        updates: Dict[str, Any],
        reviewer: User,
    ) -> None:
        """Applies manual human corrections to header and line items with full audit logging."""
        header_fields = [
            "extracted_invoice_number",
            "extracted_invoice_date",
            "extracted_due_date",
            "seller_name",
            "seller_tax_id",
            "buyer_name",
            "currency",
            "payment_terms",
            "subtotal",
            "tax_amount",
            "discount_total",
            "total_amount",
            "distributor_id",
        ]

        for field_name in header_fields:
            if field_name in updates:
                old_val = getattr(doc, field_name)
                new_val = updates[field_name]
                if str(old_val) != str(new_val):
                    setattr(doc, field_name, new_val)
                    cls._log_review_action(
                        db=db,
                        document_id=doc.id,
                        action="corrected",
                        field_name=field_name,
                        previous_value=str(old_val) if old_val is not None else None,
                        new_value=str(new_val) if new_val is not None else None,
                        actor_id=reviewer.id,
                    )

        # Line item updates
        if "lines" in updates and isinstance(updates["lines"], list):
            for l_data in updates["lines"]:
                lid = l_data.get("id")
                line_obj = None
                if lid:
                    line_obj = (
                        db.query(InvoiceDocumentLine)
                        .filter(InvoiceDocumentLine.id == lid, InvoiceDocumentLine.document_id == doc.id)
                        .first()
                    )

                if line_obj:
                    # Log corrections
                    for attr in ["description", "quantity", "unit_price", "discount", "tax_amount", "line_total", "matched_product_id"]:
                        if attr in l_data:
                            old_v = getattr(line_obj, attr)
                            new_v = l_data[attr]
                            if str(old_v) != str(new_v):
                                setattr(line_obj, attr, new_v)
                                line_obj.is_manually_corrected = True
                                cls._log_review_action(
                                    db=db,
                                    document_id=doc.id,
                                    action="corrected",
                                    field_name=f"line_{line_obj.line_number}.{attr}",
                                    previous_value=str(old_v),
                                    new_value=str(new_v),
                                    actor_id=reviewer.id,
                                )

        # Re-validate after corrections
        curr_lines = db.query(InvoiceDocumentLine).filter(InvoiceDocumentLine.document_id == doc.id).all()
        errors, warnings = DocumentValidationService.validate_and_match(db, doc, curr_lines)
        doc.validation_errors = errors
        doc.validation_warnings = warnings

    # ── 4. Explicit Conversion to Navigen Draft Invoice ───────────────────────

    @classmethod
    def create_draft_invoice_from_document(
        cls,
        db: Session,
        document_id: uuid.UUID,
        distributor_id: uuid.UUID,
        order_id: uuid.UUID,
        creator: User,
    ) -> Invoice:
        """
        Explicit, authorized business action: converts an approved OCR document into a standard Draft Invoice.
        Never bypasses existing Invoice rules or creates issued invoices automatically.
        """
        doc = db.query(InvoiceDocument).filter(InvoiceDocument.id == document_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Invoice document not found.")

        if doc.status != "approved":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Only approved OCR documents can be converted to draft invoices (current status: '{doc.status}').",
            )

        if doc.created_draft_invoice_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A draft invoice has already been created from this document.",
            )

        # Check order existence
        order = db.query(SellInOrder).filter(SellInOrder.id == order_id).first()
        if not order:
            raise HTTPException(status_code=404, detail="Sell-in order not found.")

        # Create Draft Invoice using existing Invoice model
        inv_number = doc.extracted_invoice_number or f"INV-OCR-{str(uuid.uuid4())[:8].upper()}"

        draft_invoice = Invoice(
            invoice_number=inv_number,
            distributor_id=distributor_id,
            order_id=order_id,
            issue_date=doc.extracted_invoice_date or datetime.now(timezone.utc).date(),
            due_date=doc.extracted_due_date,
            currency=doc.currency or "EGP",
            status="draft",  # Always starts as draft
            subtotal=doc.subtotal or Decimal("0.00"),
            discount_amount=doc.discount_total or Decimal("0.00"),
            tax_amount=doc.tax_amount or Decimal("0.00"),
            total_amount=doc.total_amount or Decimal("0.00"),
            remaining_receivable=doc.total_amount or Decimal("0.00"),
            created_by_id=creator.id,
        )
        db.add(draft_invoice)
        db.flush()

        doc.created_draft_invoice_id = draft_invoice.id
        cls._log_review_action(
            db=db,
            document_id=doc.id,
            action="draft_invoice_created",
            actor_id=creator.id,
            notes=f"Draft invoice {draft_invoice.invoice_number} created from document.",
        )
        db.commit()
        return draft_invoice

    # ── Audit Log Helper ──────────────────────────────────────────────────────

    @staticmethod
    def _log_review_action(
        db: Session,
        document_id: uuid.UUID,
        action: str,
        actor_id: uuid.UUID,
        field_name: Optional[str] = None,
        previous_value: Optional[str] = None,
        new_value: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> None:
        log = InvoiceDocumentReviewLog(
            document_id=document_id,
            action=action,
            field_name=field_name,
            previous_value=previous_value,
            new_value=new_value,
            notes=notes,
            actor_id=actor_id,
        )
        db.add(log)
