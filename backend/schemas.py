"""
Pydantic schemas for request/response validation.
"""

from datetime import date as DateType, time as TimeType, datetime as DateTimeType
from typing import Optional, List, Any, Dict
from pydantic import BaseModel, Field


# ─── HCP ─────────────────────────────────────────────────────────────────────

class HCPBase(BaseModel):
    name: str
    specialty: str
    institution: Optional[str] = None
    email: Optional[str] = None


class HCPOut(HCPBase):
    id: int

    class Config:
        from_attributes = True


# ─── Sample ──────────────────────────────────────────────────────────────────

class SampleOut(BaseModel):
    id: int
    name: str
    stock_quantity: int
    product_code: Optional[str] = None

    class Config:
        from_attributes = True


# ─── Interaction ─────────────────────────────────────────────────────────────

class InteractionCreate(BaseModel):
    hcp_id: int
    interaction_type: Optional[str] = "Meeting"
    date: Optional[DateType] = None
    time: Optional[TimeType] = None
    attendees: Optional[str] = None
    topics_discussed: Optional[str] = None
    materials_shared: Optional[str] = None
    samples_distributed: Optional[str] = None
    sentiment: Optional[str] = "Neutral"
    outcomes: Optional[str] = None
    follow_up_actions: Optional[str] = None


class InteractionUpdate(BaseModel):
    hcp_id: Optional[int] = None
    interaction_type: Optional[str] = None
    date: Optional[DateType] = None
    time: Optional[TimeType] = None
    attendees: Optional[str] = None
    topics_discussed: Optional[str] = None
    materials_shared: Optional[str] = None
    samples_distributed: Optional[str] = None
    sentiment: Optional[str] = None
    outcomes: Optional[str] = None
    follow_up_actions: Optional[str] = None


class InteractionOut(BaseModel):
    id: int
    hcp_id: int
    interaction_type: Optional[str] = None
    date: Optional[DateType] = None
    time: Optional[TimeType] = None
    attendees: Optional[str] = None
    topics_discussed: Optional[str] = None
    materials_shared: Optional[str] = None
    samples_distributed: Optional[str] = None
    sentiment: Optional[str] = None
    outcomes: Optional[str] = None
    follow_up_actions: Optional[str] = None
    created_at: Optional[DateTimeType] = None
    hcp: Optional[HCPOut] = None

    class Config:
        from_attributes = True


# ─── Follow-up ───────────────────────────────────────────────────────────────

class FollowUpOut(BaseModel):
    id: int
    hcp_id: Optional[int] = None
    interaction_id: Optional[int] = None
    description: str
    due_date: Optional[DateType] = None
    status: str

    class Config:
        from_attributes = True


# ─── Chat ────────────────────────────────────────────────────────────────────

class ChatMessage(BaseModel):
    role: str  # "user" | "assistant"
    content: str


class ChatRequest(BaseModel):
    message: str
    history: Optional[List[ChatMessage]] = Field(default_factory=list)
    # Optional current form state so the agent can edit existing context
    form_state: Optional[Dict[str, Any]] = None


class ChatResponse(BaseModel):
    reply: str
    form_updates: Optional[Dict[str, Any]] = None
    tool_calls: Optional[List[Dict[str, Any]]] = Field(default_factory=list)
    suggested_followups: Optional[List[str]] = Field(default_factory=list)
    interaction_id: Optional[int] = None
