"""FastAPI application entrypoint and API routes for BriefReady."""

from contextlib import asynccontextmanager
import json
import sqlite3
from fastapi import Depends, FastAPI, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from app.analyzer import AnalysisServiceError, analyze_project_request
from app.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    utc_now_iso,
    verify_password,
)
from app.config import get_settings
from app.database import db_session, init_db, row_to_brief_dict
from app.schemas import (
    AnalyzeBriefRequest,
    AuthResponse,
    BriefRecordResponse,
    BriefSummaryResponse,
    HealthResponse,
    LoginRequest,
    SignupRequest,
    UpdateBriefRequest,
    UserResponse,
)

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    provider = settings.active_llm_provider()
    if provider == "openai":
        return HealthResponse(
            status="ok",
            analysis_mode="live_ai",
            mode_label=f"Live AI Mode (OpenAI · {settings.openai_model})",
            provider=f"openai:{settings.openai_model}",
        )
    if provider == "gemini":
        return HealthResponse(
            status="ok",
            analysis_mode="live_ai",
            mode_label=f"Live AI Mode (Gemini · {settings.gemini_model})",
            provider=f"gemini:{settings.gemini_model}",
        )
    return HealthResponse(
        status="ok",
        analysis_mode="demo",
        mode_label="Demo Mode (Deterministic Sample Analysis — No API Key Configured)",
        provider="deterministic-demo-v1",
    )


@app.post("/api/auth/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest) -> AuthResponse:
    now = utc_now_iso()
    pw_hash = hash_password(payload.password)
    try:
        with db_session() as conn:
            cursor = conn.execute(
                """
                INSERT INTO users (full_name, email, company, password_hash, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (payload.full_name, payload.email, payload.company, pw_hash, now),
            )
            user_id = cursor.lastrowid
    except sqlite3.IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Please sign in instead.",
        ) from exc

    user = UserResponse(
        id=int(user_id),
        full_name=payload.full_name,
        email=payload.email,
        company=payload.company,
        created_at=now,
    )
    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=user)


@app.post("/api/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest) -> AuthResponse:
    with db_session() as conn:
        row = conn.execute(
            "SELECT id, full_name, email, company, password_hash, created_at FROM users WHERE email = ?",
            (payload.email,),
        ).fetchone()

    if row is None or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    user = UserResponse(
        id=row["id"],
        full_name=row["full_name"],
        email=row["email"],
        company=row["company"],
        created_at=row["created_at"],
    )
    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=user)


@app.get("/api/auth/me", response_model=UserResponse)
def get_me(current_user: dict = Depends(get_current_user)) -> UserResponse:
    return UserResponse(**current_user)


@app.get("/api/briefs", response_model=list[BriefSummaryResponse])
def list_briefs(current_user: dict = Depends(get_current_user)) -> list[BriefSummaryResponse]:
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM briefs WHERE user_id = ? ORDER BY updated_at DESC",
            (current_user["id"],),
        ).fetchall()

    summaries: list[BriefSummaryResponse] = []
    for row in rows:
        data = row_to_brief_dict(row)
        summaries.append(
            BriefSummaryResponse(
                id=data["id"],
                title=data["title"],
                client_name=data["client_name"],
                status=data["status"],
                analysis_mode=data["analysis_mode"],
                mode_label=data["mode_label"],
                confirmed_count=len(data["confirmed_requirements"]),
                unclear_count=len(data["unclear_requirements"]),
                missing_count=len(data["missing_information"]),
                questions_count=len(data["clarification_questions"]),
                deliverables_count=len(data["deliverables_checklist"]),
                created_at=data["created_at"],
                updated_at=data["updated_at"],
            )
        )
    return summaries


@app.post(
    "/api/briefs/analyze",
    response_model=BriefRecordResponse,
    status_code=status.HTTP_201_CREATED,
)
async def analyze_and_create_brief(
    request: AnalyzeBriefRequest,
    current_user: dict = Depends(get_current_user),
) -> BriefRecordResponse:
    try:
        result = await analyze_project_request(
            original_request=request.original_request,
            title=request.title,
        )
    except AnalysisServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    now = utc_now_iso()
    has_open_items = bool(
        result.payload.unclear_requirements or result.payload.missing_information
    )
    initial_status = "Needs Clarification" if has_open_items else "Ready"
    client_name = request.client_name or "To Be Confirmed"
    analysis_json = result.payload.model_dump_json()

    with db_session() as conn:
        cursor = conn.execute(
            """
            INSERT INTO briefs (
                user_id, title, client_name, original_request, status,
                analysis_mode, mode_label, provider_name, analysis_json,
                created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                current_user["id"],
                result.suggested_title,
                client_name,
                request.original_request,
                initial_status,
                result.analysis_mode,
                result.mode_label,
                result.provider_name,
                analysis_json,
                now,
                now,
            ),
        )
        brief_id = cursor.lastrowid
        row = conn.execute(
            "SELECT * FROM briefs WHERE id = ? AND user_id = ?",
            (brief_id, current_user["id"]),
        ).fetchone()

    return BriefRecordResponse(**row_to_brief_dict(row))


@app.get("/api/briefs/{brief_id}", response_model=BriefRecordResponse)
def get_brief(
    brief_id: int,
    current_user: dict = Depends(get_current_user),
) -> BriefRecordResponse:
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM briefs WHERE id = ? AND user_id = ?",
            (brief_id, current_user["id"]),
        ).fetchone()

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Brief not found.",
        )
    return BriefRecordResponse(**row_to_brief_dict(row))


@app.patch("/api/briefs/{brief_id}", response_model=BriefRecordResponse)
def update_brief(
    brief_id: int,
    updates: UpdateBriefRequest,
    current_user: dict = Depends(get_current_user),
) -> BriefRecordResponse:
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM briefs WHERE id = ? AND user_id = ?",
            (brief_id, current_user["id"]),
        ).fetchone()

        if row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Brief not found.",
            )

        existing = row_to_brief_dict(row)
        payload = {
            "confirmed_requirements": existing["confirmed_requirements"],
            "unclear_requirements": existing["unclear_requirements"],
            "missing_information": existing["missing_information"],
            "evidence_quotes": existing["evidence_quotes"],
            "clarification_questions": existing["clarification_questions"],
            "deliverables_checklist": existing["deliverables_checklist"],
            "project_brief": existing["project_brief"],
        }

        if updates.confirmed_requirements is not None:
            payload["confirmed_requirements"] = [
                item.model_dump() for item in updates.confirmed_requirements
            ]
        if updates.unclear_requirements is not None:
            payload["unclear_requirements"] = [
                item.model_dump() for item in updates.unclear_requirements
            ]
        if updates.missing_information is not None:
            payload["missing_information"] = [
                item.model_dump() for item in updates.missing_information
            ]
        if updates.evidence_quotes is not None:
            payload["evidence_quotes"] = [
                item.model_dump() for item in updates.evidence_quotes
            ]
        if updates.clarification_questions is not None:
            payload["clarification_questions"] = [
                item.model_dump() for item in updates.clarification_questions
            ]
        if updates.deliverables_checklist is not None:
            payload["deliverables_checklist"] = [
                item.model_dump() for item in updates.deliverables_checklist
            ]
        if updates.project_brief is not None:
            payload["project_brief"] = updates.project_brief.model_dump()

        new_title = updates.title.strip() if updates.title is not None else existing["title"]
        new_client = (
            (updates.client_name.strip() or "To Be Confirmed")
            if updates.client_name is not None
            else existing["client_name"]
        )
        new_status = updates.status if updates.status is not None else existing["status"]
        now = utc_now_iso()

        conn.execute(
            """
            UPDATE briefs
            SET title = ?, client_name = ?, status = ?, analysis_json = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (
                new_title,
                new_client,
                new_status,
                json.dumps(payload),
                now,
                brief_id,
                current_user["id"],
            ),
        )
        updated_row = conn.execute(
            "SELECT * FROM briefs WHERE id = ? AND user_id = ?",
            (brief_id, current_user["id"]),
        ).fetchone()

    return BriefRecordResponse(**row_to_brief_dict(updated_row))


@app.delete("/api/briefs/{brief_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_brief(
    brief_id: int,
    current_user: dict = Depends(get_current_user),
) -> Response:
    with db_session() as conn:
        cursor = conn.execute(
            "DELETE FROM briefs WHERE id = ? AND user_id = ?",
            (brief_id, current_user["id"]),
        )
        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Brief not found.",
            )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
