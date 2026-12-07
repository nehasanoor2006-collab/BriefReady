"""Pydantic schemas for auth, request analysis, structured briefs, and CRUD."""

from typing import Literal
from pydantic import BaseModel, Field, field_validator


class SignupRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    company: str = Field(default="", max_length=100)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned

    @field_validator("full_name", "company")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class UserResponse(BaseModel):
    id: int
    full_name: str
    email: str
    company: str
    created_at: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class ConfirmedRequirement(BaseModel):
    id: str
    title: str
    description: str
    evidence_quote: str
    category: str = "Functional"
    status: Literal["Confirmed"] = "Confirmed"


class UnclearRequirement(BaseModel):
    id: str
    title: str
    ambiguity_reason: str
    evidence_quote: str
    resolution_status: str = "To Be Confirmed"
    status: Literal["Unclear"] = "Unclear"


class MissingInfoItem(BaseModel):
    id: str
    topic: str
    why_needed: str
    status: Literal["Missing", "To Be Confirmed"] = "To Be Confirmed"
    current_value: str = "To Be Confirmed"


class EvidenceQuote(BaseModel):
    id: str
    quote: str
    linked_to: str
    classification: Literal["Confirmed", "Unclear"]


class ClarificationQuestion(BaseModel):
    id: str
    priority: Literal["High", "Medium", "Low"]
    question: str
    reason: str
    target_topic: str
    answered: bool = False
    client_answer: str = "To Be Confirmed"


class DeliverableItem(BaseModel):
    id: str
    title: str
    description: str
    completed: bool = False
    status_note: str = "Confirmed"


class EditableProjectBrief(BaseModel):
    project_summary: str
    client_goals: list[str]
    target_users: str = "To Be Confirmed"
    confirmed_scope: list[str]
    out_of_scope_or_unconfirmed: list[str]
    timeline_estimate: str = "To Be Confirmed"
    budget_estimate: str = "To Be Confirmed"
    technical_constraints: list[str]
    assumptions_and_risks: list[str]
    next_steps: list[str]


class AnalyzeBriefRequest(BaseModel):
    title: str = Field(default="", max_length=140)
    client_name: str = Field(default="", max_length=120)
    original_request: str = Field(..., min_length=20, max_length=15000)

    @field_validator("title", "client_name")
    @classmethod
    def strip_optional(cls, value: str) -> str:
        return value.strip()

    @field_validator("original_request")
    @classmethod
    def validate_request_text(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 20:
            raise ValueError(
                "Please paste a client project request of at least 20 characters so BriefReady can analyze it."
            )
        if len(cleaned.split()) < 4:
            raise ValueError(
                "Please include a bit more detail (at least 4 words) from the client's request."
            )
        return cleaned


class BriefAnalysisPayload(BaseModel):
    confirmed_requirements: list[ConfirmedRequirement]
    unclear_requirements: list[UnclearRequirement]
    missing_information: list[MissingInfoItem]
    evidence_quotes: list[EvidenceQuote]
    clarification_questions: list[ClarificationQuestion]
    deliverables_checklist: list[DeliverableItem]
    project_brief: EditableProjectBrief


class UpdateBriefRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=140)
    client_name: str | None = Field(default=None, max_length=120)
    status: Literal["Needs Clarification", "In Review", "Ready"] | None = None
    confirmed_requirements: list[ConfirmedRequirement] | None = None
    unclear_requirements: list[UnclearRequirement] | None = None
    missing_information: list[MissingInfoItem] | None = None
    evidence_quotes: list[EvidenceQuote] | None = None
    clarification_questions: list[ClarificationQuestion] | None = None
    deliverables_checklist: list[DeliverableItem] | None = None
    project_brief: EditableProjectBrief | None = None


class BriefRecordResponse(BaseModel):
    id: int
    user_id: int
    title: str
    client_name: str
    original_request: str
    status: Literal["Needs Clarification", "In Review", "Ready"]
    analysis_mode: Literal["live_ai", "demo"]
    mode_label: str
    provider_name: str
    confirmed_requirements: list[ConfirmedRequirement]
    unclear_requirements: list[UnclearRequirement]
    missing_information: list[MissingInfoItem]
    evidence_quotes: list[EvidenceQuote]
    clarification_questions: list[ClarificationQuestion]
    deliverables_checklist: list[DeliverableItem]
    project_brief: EditableProjectBrief
    created_at: str
    updated_at: str


class BriefSummaryResponse(BaseModel):
    id: int
    title: str
    client_name: str
    status: Literal["Needs Clarification", "In Review", "Ready"]
    analysis_mode: Literal["live_ai", "demo"]
    mode_label: str
    confirmed_count: int
    unclear_count: int
    missing_count: int
    questions_count: int
    deliverables_count: int
    created_at: str
    updated_at: str


class HealthResponse(BaseModel):
    status: str
    analysis_mode: Literal["live_ai", "demo"]
    mode_label: str
    provider: str
