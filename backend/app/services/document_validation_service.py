"""
Phase 2K — Invoice Document Validation & Product Matching Service

Responsibilities:
- Validate required fields, date relationships, and numeral logic
- Reconcile line totals against quantity * unit_price
- Reconcile sum of lines against invoice subtotal and grand total
- Detect duplicate invoice numbers and duplicate document uploads
- Match line items against Navigen Product catalog (code or description)
- Flag errors and warnings without silently mutating financial figures
"""

from __future__ import annotations

import difflib
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.models.invoice import Invoice
from app.models.ocr_document import InvoiceDocument, InvoiceDocumentLine
from app.models.product import Product


class DocumentValidationService:
    """Authoritative validation and product-matching engine for OCR extractions."""

    @classmethod
    def validate_and_match(
        cls,
        db: Session,
        document: InvoiceDocument,
        lines: List[InvoiceDocumentLine],
    ) -> Tuple[List[str], List[str]]:
        """
        Validates the extracted invoice document and matches its lines to the Product catalog.
        Returns (errors, warnings).
        """
        errors: List[str] = []
        warnings: List[str] = []

        # 1. Required Header Fields
        if not document.extracted_invoice_number:
            warnings.append("Invoice number was not detected.")
        if not document.extracted_invoice_date:
            warnings.append("Invoice date was not detected.")
        if not document.seller_name:
            warnings.append("Seller name was not detected.")
        if not document.buyer_name:
            warnings.append("Buyer name was not detected.")
        if document.total_amount is None:
            errors.append("Grand total amount is missing.")

        # 2. Date Logical Checks
        if document.extracted_invoice_date and document.extracted_due_date:
            if document.extracted_due_date < document.extracted_invoice_date:
                errors.append(
                    f"Due date ({document.extracted_due_date}) cannot be earlier than invoice date ({document.extracted_invoice_date})."
                )

        # 3. Duplicate Document Hash Check
        dup_doc = (
            db.query(InvoiceDocument)
            .filter(
                InvoiceDocument.file_hash == document.file_hash,
                InvoiceDocument.id != document.id,
            )
            .first()
        )
        if dup_doc:
            warnings.append(
                f"Duplicate document detected: Identical file already uploaded as {dup_doc.document_number}."
            )

        # 4. Duplicate Invoice Number Check
        if document.extracted_invoice_number:
            existing_issued = (
                db.query(Invoice)
                .filter(Invoice.invoice_number == document.extracted_invoice_number)
                .first()
            )
            if existing_issued:
                warnings.append(
                    f"Invoice number '{document.extracted_invoice_number}' already exists in Navigen issued invoices."
                )

            existing_doc = (
                db.query(InvoiceDocument)
                .filter(
                    InvoiceDocument.extracted_invoice_number == document.extracted_invoice_number,
                    InvoiceDocument.id != document.id,
                    InvoiceDocument.status.in_(["approved", "extracted", "needs_review"]),
                )
                .first()
            )
            if existing_doc:
                warnings.append(
                    f"Invoice number '{document.extracted_invoice_number}' previously submitted in document {existing_doc.document_number}."
                )

        # 5. Line Items Calculations & Total Reconciliation
        sum_lines = Decimal("0.00")
        for idx, line in enumerate(lines, start=1):
            if line.quantity and line.unit_price:
                expected_sub = (line.quantity * line.unit_price).quantize(Decimal("0.01"))
                discount = line.discount or Decimal("0.00")
                tax = line.tax_amount or Decimal("0.00")
                expected_tot = expected_sub - discount + tax

                if line.line_total is not None:
                    diff = abs(line.line_total - expected_tot)
                    if diff > Decimal("0.05"):
                        warnings.append(
                            f"Line #{idx} '{line.description}': Extracted total ({line.line_total}) differs from expected calculated total ({expected_tot})."
                        )
                    sum_lines += line.line_total
                else:
                    line.line_total = expected_tot
                    sum_lines += expected_tot

        if lines and document.total_amount is not None:
            diff = abs(sum_lines - document.total_amount)
            if diff > Decimal("0.10"):
                warnings.append(
                    f"Reconciliation discrepancy: Sum of lines ({sum_lines} {document.currency}) does not match invoice total ({document.total_amount} {document.currency}). Difference: {diff} {document.currency}."
                )

        # 6. Product Matching against Catalog
        cls._match_products(db, lines)

        return errors, warnings

    @classmethod
    def _match_products(cls, db: Session, lines: List[InvoiceDocumentLine]) -> None:
        """Fuzzy matches each line item description / product code against existing active Products."""
        active_products = db.query(Product).filter(Product.is_active == True).all()
        if not active_products:
            return

        prod_by_code = {p.code.lower(): p for p in active_products if p.code}

        for line in lines:
            if line.matched_product_id:
                continue

            # 1. Exact match on Product Code
            if line.product_code and line.product_code.lower() in prod_by_code:
                line.matched_product_id = prod_by_code[line.product_code.lower()].id
                line.match_confidence = Decimal("99.00")
                continue

            # 2. Match description similarity
            desc = (line.description or "").lower().strip()
            if not desc:
                continue

            best_match: Optional[Product] = None
            best_score = 0.0

            for p in active_products:
                # Compare against product name and arabic name
                names = [p.name.lower()]
                if p.name_ar:
                    names.append(p.name_ar.lower())

                for name in names:
                    ratio = difflib.SequenceMatcher(None, desc, name).ratio()
                    # Also check if product name is contained within description
                    if name in desc:
                        ratio = max(ratio, 0.85)
                    if ratio > best_score:
                        best_score = ratio
                        best_match = p

            # Require at least 65% match confidence
            if best_match and best_score >= 0.65:
                line.matched_product_id = best_match.id
                line.match_confidence = Decimal(str(round(best_score * 100, 2)))
