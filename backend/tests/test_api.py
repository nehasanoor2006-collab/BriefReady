"""End-to-end backend API tests for BriefReady."""

import asyncio
import os
from pathlib import Path
import tempfile
import httpx

TEST_DB = Path(tempfile.gettempdir()) / "briefready_test.db"
if TEST_DB.exists():
    TEST_DB.unlink()

os.environ["BRIEFREADY_DB_PATH"] = str(TEST_DB)
os.environ["OPENAI_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""
os.environ["LLM_PROVIDER"] = ""

from app.config import get_settings  # noqa: E402

get_settings.cache_clear()

from app.database import init_db  # noqa: E402
from app.main import app  # noqa: E402

init_db()


def test_health_reports_demo_mode_without_api_key() -> None:
    async def run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/health")
            assert resp.status_code == 200
            body = resp.json()
            assert body["status"] == "ok"
            assert body["analysis_mode"] == "demo"
            assert "Demo Mode" in body["mode_label"]

    asyncio.run(run())


def test_signup_login_analyze_edit_and_delete_workflow() -> None:
    async def run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Signup
            signup_resp = await client.post(
                "/api/auth/signup",
                json={
                    "full_name": "Aarav Mehta",
                    "email": "aarav@briefready.test",
                    "password": "password123",
                    "company": "CodeAstra Studio",
                },
            )
            assert signup_resp.status_code == 201
            token = signup_resp.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            # 2. Login with same credentials
            login_resp = await client.post(
                "/api/auth/login",
                json={"email": "aarav@briefready.test", "password": "password123"},
            )
            assert login_resp.status_code == 200
            assert login_resp.json()["user"]["email"] == "aarav@briefready.test"

            # 3. Validation error on too-short request
            bad_req = await client.post(
                "/api/briefs/analyze",
                headers=headers,
                json={"original_request": "make website"},
            )
            assert bad_req.status_code == 422

            # 4. Analyze vague client request
            sample_text = (
                "We need a modern website redesign with a booking calendar and payment checkout. "
                "It should be fast, user-friendly, and maybe integrate with our CRM soon."
            )
            analyze_resp = await client.post(
                "/api/briefs/analyze",
                headers=headers,
                json={
                    "title": "Clinic Website Redesign",
                    "client_name": "Dr. Kapoor",
                    "original_request": sample_text,
                },
            )
            assert analyze_resp.status_code == 201
            brief = analyze_resp.json()
            brief_id = brief["id"]

            assert brief["analysis_mode"] == "demo"
            assert brief["original_request"] == sample_text
            assert len(brief["confirmed_requirements"]) >= 1
            assert len(brief["unclear_requirements"]) >= 1
            assert len(brief["missing_information"]) >= 1
            assert len(brief["clarification_questions"]) >= 1
            assert len(brief["deliverables_checklist"]) >= 1

            # Verify verbatim evidence quotes exist in original_request
            for item in brief["confirmed_requirements"]:
                assert item["evidence_quote"] in sample_text
            for item in brief["unclear_requirements"]:
                assert item["evidence_quote"] in sample_text
                assert item["resolution_status"] == "To Be Confirmed"

            # Verify missing timeline/budget marked To Be Confirmed
            assert brief["project_brief"]["timeline_estimate"] == "To Be Confirmed"
            assert brief["project_brief"]["budget_estimate"] == "To Be Confirmed"

            # 5. Edit and save brief
            updated_brief = brief["project_brief"]
            updated_brief["timeline_estimate"] = "6 weeks (Confirmed via call)"
            patch_resp = await client.patch(
                f"/api/briefs/{brief_id}",
                headers=headers,
                json={"status": "In Review", "project_brief": updated_brief},
            )
            assert patch_resp.status_code == 200
            assert patch_resp.json()["status"] == "In Review"
            assert (
                patch_resp.json()["project_brief"]["timeline_estimate"]
                == "6 weeks (Confirmed via call)"
            )

            # 6. List briefs
            list_resp = await client.get("/api/briefs", headers=headers)
            assert list_resp.status_code == 200
            assert len(list_resp.json()) == 1

            # 7. Delete brief
            del_resp = await client.delete(f"/api/briefs/{brief_id}", headers=headers)
            assert del_resp.status_code == 204

    asyncio.run(run())


def test_distinct_timeline_budget_questions_and_payment_details_tbc() -> None:
    async def run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            login_resp = await client.post(
                "/api/auth/login",
                json={"email": "aarav@briefready.test", "password": "password123"},
            )
            assert login_resp.status_code == 200
            token = login_resp.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            request_text = (
                "We need a modern website built quickly on a reasonable budget. "
                "I also want payment options."
            )
            resp = await client.post(
                "/api/briefs/analyze",
                headers=headers,
                json={"original_request": request_text},
            )
            assert resp.status_code == 201
            brief = resp.json()

            # 1. All newly generated questions start unanswered
            questions = brief["clarification_questions"]
            assert all(q["answered"] is False for q in questions)
            assert all(q["client_answer"] == "To Be Confirmed" for q in questions)

            # 2. No duplicate questions; distinct timeline ('quickly') and budget ('reasonable budget')
            q_texts = [q["question"].strip().lower() for q in questions]
            assert len(q_texts) == len(set(q_texts))

            timeline_qs = [q for q in questions if q["target_topic"] == "Timeline"]
            budget_qs = [q for q in questions if q["target_topic"] == "Budget"]
            assert len(timeline_qs) == 1
            assert "quickly" in timeline_qs[0]["question"].lower()
            assert len(budget_qs) == 1
            assert "reasonable budget" in budget_qs[0]["question"].lower()
            assert not any(
                "specify concrete acceptance criteria" in q["question"].lower()
                for q in questions
            )

            # 3. Payment functionality confirmed, implementation details To Be Confirmed
            payment_reqs = [
                c
                for c in brief["confirmed_requirements"]
                if "payment" in c["title"].lower()
            ]
            assert len(payment_reqs) == 1
            assert payment_reqs[0]["status"] == "Confirmed"
            assert payment_reqs[0]["evidence_quote"] == "I also want payment options."
            assert "To Be Confirmed" in payment_reqs[0]["description"]
            assert any(
                "payment gateway" in m["topic"].lower()
                and m["current_value"] == "To Be Confirmed"
                for m in brief["missing_information"]
            )

            # 4. Deliverables must not imply unspecified payment/impl details are finalized
            payment_deliverables = [
                d
                for d in brief["deliverables_checklist"]
                if "payment" in d["title"].lower()
            ]
            assert len(payment_deliverables) == 1
            assert payment_deliverables[0]["status_note"] == "To Be Confirmed"
            assert "to be confirmed" in payment_deliverables[0]["title"].lower()

    asyncio.run(run())
