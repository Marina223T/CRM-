"""
Phase 2K — OCR Invoice Automation & Telegram API Router
"""

from __future__ import annotations

import os
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.ocr_document import (
    InvoiceDocument,
    InvoiceDocumentLine,
    InvoiceDocumentReviewLog,
    OCRProcessingJob,
)
from app.models.user import User
from app.schemas.ocr_document import (
    CreateDraftInvoiceRequest,
    InvoiceDocumentDetailResponse,
    InvoiceDocumentResponse,
    InvoiceDocumentReviewRequest,
    TelegramLinkTokenResponse,
)
from app.services.document_intake_service import DocumentIntakeService
from app.services.telegram_service import TelegramService

router = APIRouter(prefix="/ocr", tags=["ocr_invoices"])


def _check_ocr_access(current_user: User) -> None:
    """Enforces role-based document access boundaries."""
    if current_user.role == "marketing_manager":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Marketing Managers do not have access to invoice documents.",
        )


def _check_document_scoping(document: InvoiceDocument, current_user: User, db: Session) -> None:
    """Enforces organizational hierarchy scoping on individual documents."""
    if current_user.role == "admin":
        return

    if current_user.role == "rep":
        if document.submitted_by_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: Representatives can only view their own submitted documents.",
            )
        return

    if current_user.role in ["business_unit_manager", "first_line_manager", "bum", "flm"]:
        # Verify submitter is in same business unit or hierarchy
        submitter = db.query(User).filter(User.id == document.submitted_by_id).first()
        if submitter and submitter.business_unit and current_user.business_unit:
            if submitter.business_unit != current_user.business_unit:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access denied: Document submitter belongs to a different business unit.",
                )


# ── 1. Document Upload ────────────────────────────────────────────────────────

@router.post("/upload", response_model=InvoiceDocumentDetailResponse, status_code=status.HTTP_201_CREATED)
async def upload_invoice_document(
    file: UploadFile = File(...),
    auto_process: bool = Query(True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_ocr_access(current_user)

    file_bytes = await file.read()
    doc = DocumentIntakeService.save_uploaded_document(
        db=db,
        file_bytes=file_bytes,
        filename=file.filename or "invoice_upload",
        mime_type=file.content_type or "application/octet-stream",
        user_id=current_user.id,
        source="website",
        auto_process=auto_process,
    )
    return doc


# ── 2. List Documents ─────────────────────────────────────────────────────────

@router.get("/documents", response_model=List[InvoiceDocumentResponse])
def list_invoice_documents(
    status_filter: Optional[str] = Query(None, alias="status"),
    source_filter: Optional[str] = Query(None, alias="source"),
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_ocr_access(current_user)

    q = db.query(InvoiceDocument)

    # Scoping
    if current_user.role == "rep":
        q = q.filter(InvoiceDocument.submitted_by_id == current_user.id)
    elif current_user.role in ["business_unit_manager", "first_line_manager", "bum", "flm"] and current_user.business_unit:
        # Join User to match business unit
        q = q.join(User, InvoiceDocument.submitted_by_id == User.id).filter(
            User.business_unit == current_user.business_unit
        )

    if status_filter:
        q = q.filter(InvoiceDocument.status == status_filter)
    if source_filter:
        q = q.filter(InvoiceDocument.source == source_filter)
    if search:
        search_pat = f"%{search.strip()}%"
        q = q.filter(
            (InvoiceDocument.document_number.ilike(search_pat))
            | (InvoiceDocument.extracted_invoice_number.ilike(search_pat))
            | (InvoiceDocument.seller_name.ilike(search_pat))
            | (InvoiceDocument.buyer_name.ilike(search_pat))
        )

    docs = q.order_by(InvoiceDocument.created_at.desc()).offset(offset).limit(limit).all()
    return docs


# ── 3. Document Details ───────────────────────────────────────────────────────

@router.get("/documents/{document_id}", response_model=InvoiceDocumentDetailResponse)
def get_invoice_document_details(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_ocr_access(current_user)
    doc = db.query(InvoiceDocument).filter(InvoiceDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Invoice document not found.")

    _check_document_scoping(doc, current_user, db)
    return doc


# ── 4. Secure File Download / Preview ─────────────────────────────────────────

@router.get("/documents/{document_id}/file")
def get_document_file(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_ocr_access(current_user)
    doc = db.query(InvoiceDocument).filter(InvoiceDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Invoice document not found.")

    _check_document_scoping(doc, current_user, db)

    if not os.path.exists(doc.file_path):
        raise HTTPException(status_code=404, detail="Underlying document file not found on disk.")

    return FileResponse(
        path=doc.file_path,
        media_type=doc.mime_type,
        filename=doc.original_filename,
    )


# ── 5. Human Review & Correction ──────────────────────────────────────────────

@router.post("/documents/{document_id}/review", response_model=InvoiceDocumentDetailResponse)
def review_invoice_document(
    document_id: uuid.UUID,
    payload: InvoiceDocumentReviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_ocr_access(current_user)
    doc = db.query(InvoiceDocument).filter(InvoiceDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Invoice document not found.")

    _check_document_scoping(doc, current_user, db)

    updated_doc = DocumentIntakeService.review_document(
        db=db,
        document_id=doc.id,
        action=payload.action,
        reviewer=current_user,
        updates=payload.updates,
        rejection_reason=payload.rejection_reason,
    )
    return updated_doc


# ── 6. Explicit Draft Invoice Conversion ──────────────────────────────────────

@router.post("/documents/{document_id}/create-draft-invoice", status_code=status.HTTP_201_CREATED)
def convert_document_to_draft_invoice(
    document_id: uuid.UUID,
    payload: CreateDraftInvoiceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_ocr_access(current_user)
    if current_user.role not in ["admin", "business_unit_manager", "first_line_manager", "bum", "flm"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to create draft invoices.",
        )

    draft_inv = DocumentIntakeService.create_draft_invoice_from_document(
        db=db,
        document_id=document_id,
        distributor_id=payload.distributor_id,
        order_id=payload.order_id,
        creator=current_user,
    )
    return {
        "status": "success",
        "draft_invoice_id": str(draft_inv.id),
        "invoice_number": draft_inv.invoice_number,
        "message": f"Draft invoice '{draft_inv.invoice_number}' created successfully.",
    }


# ── 7. Telegram Bot Account Linking ───────────────────────────────────────────

@router.post("/telegram/generate-link-token", response_model=TelegramLinkTokenResponse)
def generate_telegram_link_token(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_ocr_access(current_user)
    token, expires_at = TelegramService.generate_linking_token(db, current_user)
    bot_user = os.getenv("TELEGRAM_BOT_USERNAME", "NavigenInvoiceBot")
    return TelegramLinkTokenResponse(
        linking_token=token,
        expires_at=expires_at,
        bot_username=bot_user,
    )


# ── 8. Telegram Bot Webhook ───────────────────────────────────────────────────

@router.post("/telegram/webhook")
async def telegram_webhook(
    request: Request,
    x_telegram_bot_api_secret_token: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    expected_secret = TelegramService.get_webhook_secret()
    if expected_secret and x_telegram_bot_api_secret_token != expected_secret:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid webhook secret token.")

    update_payload = await request.json()
    result = await TelegramService.process_telegram_update(db, update_payload)
    return result
