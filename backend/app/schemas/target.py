"""
Phase 2I — Targets & Performance Management Schemas
"""
from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


# ---------------------------------------------------------------------------
# Enums (string literals — avoids PostgreSQL ENUM sync issues)
# ---------------------------------------------------------------------------

TARGET_TYPES = ("sales_value", "sales_quantity", "sellout_quantity", "visit_count", "sample_quantity", "collection_value")
SCOPE_TYPES = ("company", "business_unit", "territory", "flm_team", "rep", "distributor")
PERIOD_TYPES = ("monthly", "quarterly", "yearly", "custom")
TARGET_STATUSES = ("active", "inactive", "archived")


# ---------------------------------------------------------------------------
# Request schemas
# ---------------------------------------------------------------------------

class TargetCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    name_ar: Optional[str] = Field(None, max_length=200)
    target_type: str
    scope_type: str
    scope_id: Optional[str] = None  # UUID or BU name text
    product_id: Optional[uuid.UUID] = None
    period_type: str
    period_start: datetime
    period_end: datetime
    target_value: Decimal = Field(..., gt=0)
    notes: Optional[str] = None

    @field_validator("target_type")
    @classmethod
    def validate_target_type(cls, v: str) -> str:
        if v not in TARGET_TYPES:
            raise ValueError(f"target_type must be one of {TARGET_TYPES}")
        return v

    @field_validator("scope_type")
    @classmethod
    def validate_scope_type(cls, v: str) -> str:
        if v not in SCOPE_TYPES:
            raise ValueError(f"scope_type must be one of {SCOPE_TYPES}")
        return v

    @field_validator("period_type")
    @classmethod
    def validate_period_type(cls, v: str) -> str:
        if v not in PERIOD_TYPES:
            raise ValueError(f"period_type must be one of {PERIOD_TYPES}")
        return v


class TargetUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=200)
    name_ar: Optional[str] = Field(None, max_length=200)
    target_value: Optional[Decimal] = Field(None, gt=0)
    scope_type: Optional[str] = None
    scope_id: Optional[str] = None
    product_id: Optional[uuid.UUID] = None
    period_type: Optional[str] = None
    period_start: Optional[datetime] = None
    period_end: Optional[datetime] = None
    status: Optional[str] = None
    notes: Optional[str] = None

    @field_validator("scope_type")
    @classmethod
    def validate_scope_type(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in SCOPE_TYPES:
            raise ValueError(f"scope_type must be one of {SCOPE_TYPES}")
        return v

    @field_validator("period_type")
    @classmethod
    def validate_period_type(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in PERIOD_TYPES:
            raise ValueError(f"period_type must be one of {PERIOD_TYPES}")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in TARGET_STATUSES:
            raise ValueError(f"status must be one of {TARGET_STATUSES}")
        return v


# ---------------------------------------------------------------------------
# Response schemas
# ---------------------------------------------------------------------------

class ScopeInfo(BaseModel):
    scope_type: str
    scope_id: Optional[str]
    scope_name: Optional[str]  # resolved display name


class TargetResponse(BaseModel):
    id: uuid.UUID
    name: str
    name_ar: Optional[str]
    target_type: str
    scope_type: str
    scope_id: Optional[str]
    scope_name: Optional[str]
    product_id: Optional[uuid.UUID]
    product_name: Optional[str]
    period_type: str
    period_start: datetime
    period_end: datetime
    target_value: Decimal
    achieved_value: Optional[Decimal]
    achievement_pct: Optional[Decimal]
    status: str
    notes: Optional[str]
    created_by_id: Optional[uuid.UUID]
    created_by_name: Optional[str]
    updated_by_id: Optional[uuid.UUID]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class TargetListResponse(BaseModel):
    items: List[TargetResponse]
    total: int
    page: int
    page_size: int


class TargetAchievementDetail(BaseModel):
    target_id: uuid.UUID
    target_type: str
    target_value: Decimal
    achieved_value: Decimal
    achievement_pct: Decimal
    formula: str
    source_table: str
    filters_applied: dict
    period_start: datetime
    period_end: datetime


class TargetSummaryResponse(BaseModel):
    total_targets: int
    active_targets: int
    total_target_value: Decimal
    total_achieved_value: Decimal
    overall_attainment_pct: Optional[Decimal]
    by_type: dict  # target_type -> {target_value, achieved_value, attainment_pct}


class RepLeaderboardEntry(BaseModel):
    rep_id: uuid.UUID
    rep_name: str
    target_count: int
    total_target_value: Decimal
    total_achieved_value: Decimal
    attainment_pct: Optional[Decimal]


class RepLeaderboardResponse(BaseModel):
    items: List[RepLeaderboardEntry]
    period_start: Optional[datetime]
    period_end: Optional[datetime]


class TargetAuditLogResponse(BaseModel):
    id: uuid.UUID
    target_id: uuid.UUID
    action: str
    actor_id: Optional[uuid.UUID]
    actor_name: Optional[str]
    old_value: Optional[dict]
    new_value: Optional[dict]
    created_at: datetime

    class Config:
        from_attributes = True
