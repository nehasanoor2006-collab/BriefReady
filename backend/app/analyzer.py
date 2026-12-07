"""Requirement clarification analyzer supporting Live LLM APIs and deterministic Demo Mode."""

from dataclasses import dataclass
import json
import re
import httpx
from pydantic import ValidationError
from app.config import Settings, get_settings
from app.schemas import (
    BriefAnalysisPayload,
    ClarificationQuestion,
    ConfirmedRequirement,
    DeliverableItem,
    EditableProjectBrief,
    EvidenceQuote,
    MissingInfoItem,
    UnclearRequirement,
)


class AnalysisServiceError(Exception):
    """Raised when live LLM analysis fails or returns invalid structured data."""


@dataclass
class AnalysisResult:
    payload: BriefAnalysisPayload
    analysis_mode: str  # "live_ai" | "demo"
    mode_label: str
    provider_name: str
    suggested_title: str


SYSTEM_PROMPT = """You are BriefReady, a senior technical product analyst helping agencies and freelancers turn vague client requests into accurate, evidence-backed project briefs.

STRICT RULES:
1. NEVER invent, assume, or hallucinate missing client requirements, timelines, budgets, tech stacks, or target personas.
2. Preserve ambiguity honestly. Any unresolved, unspecified, or ambiguous detail MUST be marked "To Be Confirmed".
3. Distinguish between a confirmed high-level requirement and its unspecified implementation details. For example, if the client says "I also want payment options", mark the need for payment functionality as "Confirmed", while keeping the payment gateway/provider and supported payment methods as "To Be Confirmed".
4. Every Confirmed Requirement and Unclear Requirement MUST include an `evidence_quote` copied VERBATIM from the user's original_request.
5. Do NOT generate duplicate clarification questions or repeat generic scope questions for the same quote. Generate distinct, specific questions for informal timeline phrases (e.g., "quickly") and budget phrases (e.g., "reasonable budget").
6. Deliverables must NEVER imply that unspecified implementation details are finalized; mark deliverables with open implementation choices as "To Be Confirmed" in `status_note` and wording.
7. Return ONLY valid JSON matching the exact schema requested. No markdown fences, no commentary.

JSON SCHEMA:
{
  "confirmed_requirements": [
    {
      "id": "conf-1",
      "title": "Short requirement title",
      "description": "What is explicitly confirmed without adding unstated scope",
      "evidence_quote": "exact substring from original_request",
      "category": "Functional | Design | Platform | Integration | Business",
      "status": "Confirmed"
    }
  ],
  "unclear_requirements": [
    {
      "id": "unc-1",
      "title": "Short title of ambiguous point",
      "ambiguity_reason": "Why this phrase is vague or needs narrowing down",
      "evidence_quote": "exact substring from original_request",
      "resolution_status": "To Be Confirmed",
      "status": "Unclear"
    }
  ],
  "missing_information": [
    {
      "id": "miss-1",
      "topic": "Missing topic name",
      "why_needed": "Why the delivery team needs this before estimating or building",
      "status": "To Be Confirmed",
      "current_value": "To Be Confirmed"
    }
  ],
  "evidence_quotes": [
    {
      "id": "ev-1",
      "quote": "exact substring from original_request",
      "linked_to": "Title of linked requirement",
      "classification": "Confirmed | Unclear"
    }
  ],
  "clarification_questions": [
    {
      "id": "q-1",
      "priority": "High | Medium | Low",
      "question": "Clear client-ready question",
      "reason": "What decision this unlocks",
      "target_topic": "Scope | Timeline | Budget | Users | Technical | Design",
      "answered": false,
      "client_answer": "To Be Confirmed"
    }
  ],
  "deliverables_checklist": [
    {
      "id": "del-1",
      "title": "Deliverable name",
      "description": "Concrete deliverable grounded strictly in the request",
      "completed": false,
      "status_note": "Confirmed | To Be Confirmed"
    }
  ],
  "project_brief": {
    "project_summary": "Factual summary strictly based on what the client wrote",
    "client_goals": ["Goal stated by client"],
    "target_users": "Explicit target users or 'To Be Confirmed'",
    "confirmed_scope": ["Confirmed scope bullet"],
    "out_of_scope_or_unconfirmed": ["Unclear/unconfirmed item — To Be Confirmed"],
    "timeline_estimate": "Explicit timeline or 'To Be Confirmed'",
    "budget_estimate": "Explicit budget or 'To Be Confirmed'",
    "technical_constraints": ["Explicit constraint or 'To Be Confirmed'"],
    "assumptions_and_risks": ["Risk due to missing info"],
    "next_steps": ["Send prioritized clarification questions to client"]
  }
}
"""


VAGUE_PATTERNS: list[tuple[str, str, str]] = [
    (
        r"\b(modern|clean|sleek|fresh|cool|nice|professional|good looking)\b",
        "Subjective aesthetic term without brand guidelines, reference examples, or design system criteria.",
        "Design",
    ),
    (
        r"\b(fast|quick|quickly|asap|soon|urgent|right away|few weeks)\b",
        "Timeline or performance expectation is stated informally without a concrete date or measurable SLA.",
        "Timeline",
    ),
    (
        r"\b(simple|easy|user[- ]friendly|intuitive|seamless|smooth)\b",
        "Usability expectation lacks measurable acceptance criteria or target user workflow definitions.",
        "Scope",
    ),
    (
        r"\b(ai|smart|intelligent|automation|automate)\b",
        "AI/automation capability is mentioned broadly without specifying inputs, outputs, accuracy expectations, or model constraints.",
        "Scope",
    ),
    (
        r"\b(dashboard|analytics|reports?|reporting)\b",
        "Reporting/dashboard need is mentioned without specifying required metrics, charts, filters, or export formats.",
        "Scope",
    ),
    (
        r"\b(integrat(e|ion|ions)|sync|connect|api)\b",
        "Third-party integration is referenced without naming exact systems, API versions, or data-sync direction.",
        "Technical",
    ),
    (
        r"\b(maybe|probably|possibly|something like|kind of|sort of|etc\.?|and more)\b",
        "Open-ended phrasing leaves exact feature boundaries undefined.",
        "Scope",
    ),
    (
        r"\b(scalable|enterprise|secure|robust)\b",
        "Non-functional expectation needs concrete volume, concurrency, or compliance targets.",
        "Technical",
    ),
    (
        r"\b(affordable|cheap|reasonable budget|not too expensive|flexible budget)\b",
        "Budget expectation is qualitative rather than a defined numerical range.",
        "Budget",
    ),
]

CONFIRMED_PATTERNS: list[tuple[str, str, str, str]] = [
    (
        r"\b(web\s*app|website|web\s*platform|portal|landing\s*page|site)\b",
        "Web Application / Website Required",
        "Functional",
        "Client confirmed the need for a web presence/application; exact page structure, tech stack, and responsive breakpoints remain To Be Confirmed.",
    ),
    (
        r"\b(mobile\s*app|ios|android|react\s*native|flutter)\b",
        "Mobile Application Support Required",
        "Platform",
        "Client confirmed mobile application support; target OS versions, offline support, and distribution channels remain To Be Confirmed.",
    ),
    (
        r"\b(redesign|revamp|rebuild|refresh)\b",
        "Existing Experience Redesign",
        "Design",
        "Client confirmed a redesign of an existing product; visual direction, design assets, and migration scope remain To Be Confirmed.",
    ),
    (
        r"\b(login|sign\s*up|auth(entication)?|account|user\s*roles?|permissions?)\b",
        "User Authentication & Access",
        "Functional",
        "Client confirmed user login/account functionality; authentication methods (e.g., email/password, SSO, OTP) and role permissions remain To Be Confirmed.",
    ),
    (
        r"\b(book(ing)?|appointment|schedul(e|ing)|calendar|slot)\b",
        "Booking & Scheduling Workflow",
        "Functional",
        "Client confirmed booking/scheduling functionality; slot rules, cancellations, timezone handling, and calendar sync remain To Be Confirmed.",
    ),
    (
        r"\b(payments?|checkout|cart|stripe|razorpay|paypal|upi|billing|subscription|invoice)\b",
        "Payment Functionality Required",
        "Integration",
        "Client confirmed the need for payment functionality; specific payment gateway/provider and supported payment methods remain To Be Confirmed.",
    ),
    (
        r"\b(e-?commerce|store|catalog|product\s*list|inventory|orders?)\b",
        "E-commerce & Order Management",
        "Functional",
        "Client confirmed e-commerce/catalog functionality; SKU structure, tax/shipping rules, and fulfillment workflows remain To Be Confirmed.",
    ),
    (
        r"\b(admin\s*panel|admin\s*dashboard|back\s*office|cms|manage\s*content)\b",
        "Admin Management Interface",
        "Functional",
        "Client confirmed an admin/content management interface; exact editable entities, approval flows, and audit rules remain To Be Confirmed.",
    ),
    (
        r"\b(email|sms|whatsapp|notification|alert|reminder)\b",
        "Notifications & Messaging",
        "Integration",
        "Client confirmed notification/messaging capability; delivery providers, templates, and trigger rules remain To Be Confirmed.",
    ),
    (
        r"\b(search|filter|sort)\b",
        "Search & Filtering Capability",
        "Functional",
        "Client confirmed search/filtering functionality; searchable fields, facet criteria, and ranking behavior remain To Be Confirmed.",
    ),
    (
        r"\b(upload|file|pdf|document|export|csv)\b",
        "Document / Data Handling",
        "Functional",
        "Client confirmed file/document handling; supported formats, size limits, and storage retention rules remain To Be Confirmed.",
    ),
]


def _split_clauses(text: str) -> list[str]:
    """Split text into non-empty verbatim sentences/clauses preserving exact characters."""
    raw_parts = re.split(r"(?<=[.!?])\s+|\n+", text.strip())
    clauses: list[str] = []
    for part in raw_parts:
        cleaned = part.strip()
        if len(cleaned) >= 6:
            clauses.append(cleaned)
    if not clauses and text.strip():
        clauses.append(text.strip())
    return clauses


def _find_matching_clause(text: str, pattern: str) -> str | None:
    for clause in _split_clauses(text):
        if re.search(pattern, clause, flags=re.IGNORECASE):
            return clause
    return None


def _derive_title(title: str, original_request: str) -> str:
    if title.strip():
        return title.strip()
    first_clause = _split_clauses(original_request)[0]
    words = first_clause.split()
    snippet = " ".join(words[:7]).rstrip(".,;:!?")
    return f"{snippet} Brief" if snippet else "Untitled Client Brief"


def _ensure_verbatim_quotes(
    payload: BriefAnalysisPayload, original_request: str
) -> BriefAnalysisPayload:
    """Verify quotes appear in original_request; preserve verbatim integrity."""
    clauses = _split_clauses(original_request)
    fallback_quote = clauses[0] if clauses else original_request[:120]
    lower_req = original_request.lower()

    for item in payload.confirmed_requirements:
        if not item.evidence_quote or item.evidence_quote.lower() not in lower_req:
            item.evidence_quote = fallback_quote

    for item in payload.unclear_requirements:
        if not item.evidence_quote or item.evidence_quote.lower() not in lower_req:
            item.evidence_quote = fallback_quote
        if not item.resolution_status.strip():
            item.resolution_status = "To Be Confirmed"

    for eq in payload.evidence_quotes:
        if not eq.quote or eq.quote.lower() not in lower_req:
            eq.quote = fallback_quote

    return payload


def run_demo_analysis(original_request: str, title: str = "") -> AnalysisResult:
    """Deterministic analyzer that extracts exact quotes from the input without inventing facts."""
    clauses = _split_clauses(original_request)
    lower_req = original_request.lower()

    confirmed: list[ConfirmedRequirement] = []
    unclear: list[UnclearRequirement] = []
    evidence: list[EvidenceQuote] = []
    seen_confirmed_titles: set[str] = set()
    seen_unclear_reasons: set[str] = set()
    confirmed_details_tbc: dict[str, bool] = {}

    payment_provider_match = re.search(
        r"\b(stripe|razorpay|paypal|square|adyen|cashfree|payu|braintree)\b",
        lower_req,
    )
    payment_methods_match = re.search(
        r"\b(upi|credit\s*cards?|debit\s*cards?|cards?|net\s*banking|wallets?|apple\s*pay|google\s*pay|cod|cash\s*on\s*delivery)\b",
        lower_req,
    )
    payment_details_missing = not (payment_provider_match and payment_methods_match)

    for pattern, req_title, category, default_desc in CONFIRMED_PATTERNS:
        clause = _find_matching_clause(original_request, pattern)
        if clause and req_title not in seen_confirmed_titles:
            seen_confirmed_titles.add(req_title)
            idx = len(confirmed) + 1
            description = default_desc
            details_tbc = True

            if req_title == "Payment Functionality Required":
                if payment_provider_match and payment_methods_match:
                    description = (
                        f"Client confirmed payment functionality using {payment_provider_match.group(0)} "
                        f"with {payment_methods_match.group(0)}; edge cases and refund rules remain To Be Confirmed."
                    )
                    details_tbc = False
                elif payment_provider_match:
                    description = (
                        f"Client confirmed payment functionality using {payment_provider_match.group(0)}; "
                        "supported payment methods remain To Be Confirmed."
                    )
                elif payment_methods_match:
                    description = (
                        f"Client confirmed payment functionality supporting {payment_methods_match.group(0)}; "
                        "payment gateway/provider remains To Be Confirmed."
                    )

            confirmed_details_tbc[req_title] = details_tbc
            confirmed.append(
                ConfirmedRequirement(
                    id=f"conf-{idx}",
                    title=req_title,
                    description=description,
                    evidence_quote=clause,
                    category=category,
                )
            )
            evidence.append(
                EvidenceQuote(
                    id=f"ev-c-{idx}",
                    quote=clause,
                    linked_to=req_title,
                    classification="Confirmed",
                )
            )

    if not confirmed and clauses:
        confirmed_details_tbc["Core Project Request Stated"] = True
        confirmed.append(
            ConfirmedRequirement(
                id="conf-1",
                title="Core Project Request Stated",
                description="Primary request statement captured directly from client text; detailed functional scope and implementation specifics remain To Be Confirmed.",
                evidence_quote=clauses[0],
                category="Business",
            )
        )
        evidence.append(
            EvidenceQuote(
                id="ev-c-1",
                quote=clauses[0],
                linked_to="Core Project Request Stated",
                classification="Confirmed",
            )
        )

    unclear_meta: list[tuple[UnclearRequirement, str, str]] = []
    for pattern, reason, topic in VAGUE_PATTERNS:
        clause = _find_matching_clause(original_request, pattern)
        if clause and reason not in seen_unclear_reasons:
            match = re.search(pattern, clause, flags=re.IGNORECASE)
            matched_term = match.group(0) if match else "phrasing"
            seen_unclear_reasons.add(reason)
            idx = len(unclear) + 1
            req_title = f"Ambiguous '{matched_term}' expectation"
            unc_item = UnclearRequirement(
                id=f"unc-{idx}",
                title=req_title,
                ambiguity_reason=reason,
                evidence_quote=clause,
                resolution_status="To Be Confirmed",
            )
            unclear.append(unc_item)
            unclear_meta.append((unc_item, topic, matched_term))
            evidence.append(
                EvidenceQuote(
                    id=f"ev-u-{idx}",
                    quote=clause,
                    linked_to=req_title,
                    classification="Unclear",
                )
            )

    if not unclear:
        target_clause = clauses[-1] if clauses else original_request
        unc_item = UnclearRequirement(
            id="unc-1",
            title="Detailed acceptance criteria not specified",
            ambiguity_reason="Request describes high-level intent without granular user flows, edge cases, or acceptance criteria.",
            evidence_quote=target_clause,
            resolution_status="To Be Confirmed",
        )
        unclear.append(unc_item)
        unclear_meta.append((unc_item, "Scope", "acceptance criteria"))
        evidence.append(
            EvidenceQuote(
                id="ev-u-1",
                quote=target_clause,
                linked_to="Detailed acceptance criteria not specified",
                classification="Unclear",
            )
        )

    # Check explicitly stated timeline, budget, users, etc. — never invent missing ones
    timeline_match = re.search(
        r"(\b\d+\s*(weeks?|months?|days?)\b|\bQ[1-4]\s*20\d{2}\b|\bby\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b)",
        original_request,
        flags=re.IGNORECASE,
    )
    budget_match = re.search(
        r"([$₹€£]\s?\d[\d,\.]*\s*[kKmM]?|\b\d[\d,\.]*\s*(usd|inr|eur|gbp|dollars|rupees|lakhs?)\b)",
        original_request,
        flags=re.IGNORECASE,
    )
    users_match = re.search(
        r"\b(customers|patients|doctors|students|teachers|admins?|staff|teams|b2b|b2c|vendors|merchants|buyers|employees|clients)\b",
        original_request,
        flags=re.IGNORECASE,
    )
    has_hosting = bool(
        re.search(r"\b(aws|gcp|azure|vercel|render|cloud|hosting|domain|on-?prem)\b", lower_req)
    )
    has_design_assets = bool(
        re.search(r"\b(figma|brand\s*guidelines|logo|design\s*system|wireframes?)\b", lower_req)
    )
    has_metrics = bool(
        re.search(r"\b(kpi|conversion|metric|target|traffic|users\s+per\s+day|sla)\b", lower_req)
    )

    timeline_vague = next(
        ((u, term) for u, topic, term in unclear_meta if topic == "Timeline"), None
    )
    budget_vague = next(
        ((u, term) for u, topic, term in unclear_meta if topic == "Budget"), None
    )
    design_vague = next(
        ((u, term) for u, topic, term in unclear_meta if topic == "Design"), None
    )

    missing: list[MissingInfoItem] = []
    questions: list[ClarificationQuestion] = []
    seen_question_keys: set[str] = set()

    def add_question(
        priority: str, question: str, reason: str, target_topic: str
    ) -> None:
        normalized = re.sub(r"\s+", " ", question.strip().lower())
        if normalized in seen_question_keys:
            return
        seen_question_keys.add(normalized)
        questions.append(
            ClarificationQuestion(
                id=f"q-{len(questions) + 1}",
                priority=priority,  # type: ignore[arg-type]
                question=question,
                reason=reason,
                target_topic=target_topic,
            )
        )

    if not users_match:
        missing.append(
            MissingInfoItem(
                id=f"miss-{len(missing) + 1}",
                topic="Target Users & Roles",
                why_needed="Determines user journeys, permissions, and onboarding complexity.",
                status="To Be Confirmed",
                current_value="To Be Confirmed",
            )
        )
        add_question(
            "High",
            "Who are the primary user roles (e.g., end customers, staff, admins), and what should each role be able to do?",
            "Required to define authentication, permissions, and core screens.",
            "Users",
        )

    if not timeline_match:
        missing.append(
            MissingInfoItem(
                id=f"miss-{len(missing) + 1}",
                topic="Target Launch Timeline & Milestones",
                why_needed="Shapes MVP scope prioritization and delivery phasing.",
                status="To Be Confirmed",
                current_value="To Be Confirmed",
            )
        )
        if timeline_vague:
            _, term = timeline_vague
            add_question(
                "High",
                f"You mentioned needing delivery \"{term}\" — what is your exact target launch date or milestone deadline?",
                "Replaces informal urgency phrasing with a concrete delivery schedule.",
                "Timeline",
            )
        else:
            add_question(
                "High",
                "What is your target launch date, and are there any fixed business deadlines or phased MVP milestones?",
                "Prevents unrealistic sprint planning and clarifies MVP vs Phase 2 scope.",
                "Timeline",
            )

    if not budget_match:
        missing.append(
            MissingInfoItem(
                id=f"miss-{len(missing) + 1}",
                topic="Budget Range & Commercial Scope",
                why_needed="Ensures proposed architecture and feature scope fit the available investment.",
                status="To Be Confirmed",
                current_value="To Be Confirmed",
            )
        )
        if budget_vague:
            _, term = budget_vague
            add_question(
                "High",
                f"You mentioned a \"{term}\" — what numerical budget range is allocated for the initial release?",
                "Replaces qualitative budget phrasing with a concrete range for scoping.",
                "Budget",
            )
        else:
            add_question(
                "High",
                "What budget range has been allocated for the initial release, and does it need to cover ongoing hosting or maintenance?",
                "Aligns technical options and build scope with client expectations.",
                "Budget",
            )

    if "Payment Functionality Required" in seen_confirmed_titles and payment_details_missing:
        missing.append(
            MissingInfoItem(
                id=f"miss-{len(missing) + 1}",
                topic="Payment Gateway & Supported Payment Methods",
                why_needed="Payment functionality is confirmed, but provider choice and payment methods determine integration and compliance scope.",
                status="To Be Confirmed",
                current_value="To Be Confirmed",
            )
        )
        add_question(
            "High",
            "Which payment gateway/provider (e.g., Stripe, Razorpay, PayPal) and payment methods (cards, UPI, netbanking, wallets) should be supported?",
            "Payment need is confirmed, while gateway and payment methods remain To Be Confirmed.",
            "Technical",
        )

    if not has_design_assets or design_vague:
        if not has_design_assets:
            missing.append(
                MissingInfoItem(
                    id=f"miss-{len(missing) + 1}",
                    topic="Brand Assets, Copy & UI References",
                    why_needed="Clarifies whether brand guidelines, copywriting, and UI designs already exist or must be scoped.",
                    status="To Be Confirmed",
                    current_value="To Be Confirmed",
                )
            )
        if design_vague:
            _, term = design_vague
            add_question(
                "Medium",
                f"You asked for a \"{term}\" aesthetic — do you have existing brand guidelines, logos, or reference websites that show the style you want?",
                "Turns subjective visual expectations into concrete design references.",
                "Design",
            )
        else:
            add_question(
                "Medium",
                "Do you already have logos, brand guidelines, content copy, or reference products you like, or should UI/UX design be included?",
                "Avoids hidden design and copywriting delays.",
                "Design",
            )

    if not has_hosting:
        missing.append(
            MissingInfoItem(
                id=f"miss-{len(missing) + 1}",
                topic="Hosting, Ownership & Compliance Constraints",
                why_needed="Identifies preferred cloud accounts, existing domain/systems, and data privacy requirements.",
                status="To Be Confirmed",
                current_value="To Be Confirmed",
            )
        )
        add_question(
            "Medium",
            "Are there preferred cloud providers, existing systems we must connect with, or data compliance rules (e.g., GDPR/HIPAA/DPDP)?",
            "Prevents late architectural changes or compliance blockers.",
            "Technical",
        )

    if not has_metrics:
        missing.append(
            MissingInfoItem(
                id=f"miss-{len(missing) + 1}",
                topic="Success Criteria & Launch KPIs",
                why_needed="Establishes how the client will measure whether the project succeeded.",
                status="To Be Confirmed",
                current_value="To Be Confirmed",
            )
        )
        add_question(
            "Low",
            "What top 2–3 measurable outcomes will make this launch a success 60 days after go-live?",
            "Focuses UX and analytics instrumentation on business value.",
            "Scope",
        )

    # Add at most one distinct non-Timeline/Budget/Design question per unique unclear quote
    covered_scope_quotes: set[str] = set()
    for unc_item, topic, matched_term in unclear_meta:
        if topic in ("Timeline", "Budget", "Design"):
            continue
        quote_key = unc_item.evidence_quote.strip().lower()
        if quote_key in covered_scope_quotes:
            continue
        covered_scope_quotes.add(quote_key)
        if topic == "Technical":
            add_question(
                "Medium",
                f"Regarding \"{unc_item.evidence_quote}\", which exact third-party systems or technical targets (e.g., APIs, scale, security standards) must be supported?",
                unc_item.ambiguity_reason,
                "Technical",
            )
        else:
            add_question(
                "Medium",
                f"Regarding \"{matched_term}\" in \"{unc_item.evidence_quote}\", what specific features or acceptance criteria are in scope for v1?",
                unc_item.ambiguity_reason,
                "Scope",
            )

    # Sort questions High -> Medium -> Low
    priority_rank = {"High": 0, "Medium": 1, "Low": 2}
    questions.sort(key=lambda q: priority_rank[q.priority])
    for idx, q in enumerate(questions, start=1):
        q.id = f"q-{idx}"

    deliverables: list[DeliverableItem] = [
        DeliverableItem(
            id="del-1",
            title="Discovery & Scope Sign-Off Document",
            description="Finalize responses to open clarification questions and lock MVP scope.",
            completed=False,
            status_note="To Be Confirmed",
        )
    ]
    for idx, req in enumerate(confirmed, start=2):
        details_tbc = confirmed_details_tbc.get(req.title, True)
        if req.title == "Payment Functionality Required" and payment_details_missing:
            deliverables.append(
                DeliverableItem(
                    id=f"del-{idx}",
                    title="Payment Integration (Gateway & Methods To Be Confirmed)",
                    description="Implement payment functionality once the payment gateway/provider and supported payment methods are confirmed.",
                    completed=False,
                    status_note="To Be Confirmed",
                )
            )
        elif details_tbc:
            base_name = req.title.removesuffix(" Required")
            deliverables.append(
                DeliverableItem(
                    id=f"del-{idx}",
                    title=f"{base_name} (Details To Be Confirmed)",
                    description=f"Scope requested (\"{req.evidence_quote}\"); finalize concrete specifications and acceptance criteria before implementation.",
                    completed=False,
                    status_note="To Be Confirmed",
                )
            )
        else:
            deliverables.append(
                DeliverableItem(
                    id=f"del-{idx}",
                    title=f"{req.title.removesuffix(' Required')} Module",
                    description=f"Build and verify {req.title.lower()} based on confirmed scope ({req.evidence_quote}).",
                    completed=False,
                    status_note="Confirmed",
                )
            )
    deliverables.append(
        DeliverableItem(
            id=f"del-{len(deliverables) + 1}",
            title="QA Testing, Handover & Deployment",
            description="End-to-end verification and production release once hosting target is confirmed.",
            completed=False,
            status_note="To Be Confirmed" if not has_hosting else "Confirmed",
        )
    )

    confirmed_scope_bullets = [f"{c.title}: {c.description}" for c in confirmed]
    unconfirmed_bullets = [f"{u.title} — To Be Confirmed" for u in unclear] + [
        f"{m.topic} — To Be Confirmed" for m in missing
    ]

    user_summary = (
        f"Explicitly mentioned user group(s) from request (exact roles To Be Confirmed): '{users_match.group(0)}'"
        if users_match
        else "To Be Confirmed"
    )
    timeline_summary = (
        f"Mentioned '{timeline_match.group(0)}' (exact milestone dates To Be Confirmed)"
        if timeline_match
        else "To Be Confirmed"
    )
    budget_summary = (
        f"Mentioned '{budget_match.group(0)}' (final commercial scope To Be Confirmed)"
        if budget_match
        else "To Be Confirmed"
    )

    first_sentence = clauses[0] if clauses else original_request
    project_brief = EditableProjectBrief(
        project_summary=(
            f"Client request summary grounded strictly in submitted text: \"{first_sentence}\" "
            f"({len(confirmed)} confirmed point(s), {len(unclear)} unclear point(s), and {len(missing)} missing area(s) marked To Be Confirmed)."
        ),
        client_goals=[c.evidence_quote for c in confirmed[:3]],
        target_users=user_summary,
        confirmed_scope=confirmed_scope_bullets,
        out_of_scope_or_unconfirmed=unconfirmed_bullets,
        timeline_estimate=timeline_summary,
        budget_estimate=budget_summary,
        technical_constraints=(
            ["Hosting / stack details referenced in request — exact specs To Be Confirmed"]
            if has_hosting
            else ["To Be Confirmed (no hosting, stack, or compliance constraints specified)"]
        ),
        assumptions_and_risks=[
            "Scope creep risk until ambiguous terms in the original request are clarified.",
            "Delivery dates and cost estimates cannot be finalized while timeline/budget remain To Be Confirmed.",
        ],
        next_steps=[
            "Send the prioritized clarification questions to the client.",
            "Update 'To Be Confirmed' fields in the Brief Editor once client answers arrive.",
            "Obtain written sign-off on the deliverables checklist before starting implementation.",
        ],
    )

    payload = BriefAnalysisPayload(
        confirmed_requirements=confirmed,
        unclear_requirements=unclear,
        missing_information=missing,
        evidence_quotes=evidence,
        clarification_questions=questions,
        deliverables_checklist=deliverables,
        project_brief=project_brief,
    )

    return AnalysisResult(
        payload=payload,
        analysis_mode="demo",
        mode_label="Demo Mode (Deterministic Sample Analysis — No LLM API Key Configured)",
        provider_name="deterministic-demo-v1",
        suggested_title=_derive_title(title, original_request),
    )


async def _call_openai_llm(
    original_request: str, settings: Settings
) -> BriefAnalysisPayload:
    url = f"{settings.openai_base_url}/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.openai_api_key}",
        "Content-Type": "application/json",
    }
    body = {
        "model": settings.openai_model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": f"Analyze this vague client project request and return strict JSON:\n\n{original_request}",
            },
        ],
    }
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(url, headers=headers, json=body)
    if resp.status_code >= 400:
        raise AnalysisServiceError(
            f"OpenAI API returned HTTP {resp.status_code}: {resp.text[:250]}"
        )
    data = resp.json()
    content = data["choices"][0]["message"]["content"]
    raw_json = json.loads(content)
    return BriefAnalysisPayload.model_validate(raw_json)


async def _call_gemini_llm(
    original_request: str, settings: Settings
) -> BriefAnalysisPayload:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_model}:generateContent"
    )
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": settings.gemini_api_key,
    }
    body = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": f"Analyze this vague client project request and return strict JSON:\n\n{original_request}"
                    }
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(url, headers=headers, json=body)
    if resp.status_code >= 400:
        raise AnalysisServiceError(
            f"Gemini API returned HTTP {resp.status_code}: {resp.text[:250]}"
        )
    data = resp.json()
    content = data["candidates"][0]["content"]["parts"][0]["text"]
    raw_json = json.loads(content)
    return BriefAnalysisPayload.model_validate(raw_json)


async def analyze_project_request(
    original_request: str, title: str = ""
) -> AnalysisResult:
    settings = get_settings()
    provider = settings.active_llm_provider()

    if provider is None:
        return run_demo_analysis(original_request=original_request, title=title)

    try:
        if provider == "openai":
            payload = await _call_openai_llm(original_request, settings)
            model_name = settings.openai_model
        elif provider == "gemini":
            payload = await _call_gemini_llm(original_request, settings)
            model_name = settings.gemini_model
        else:
            raise AnalysisServiceError(f"Unsupported LLM provider: {provider}")
    except (httpx.HTTPError, KeyError, IndexError, json.JSONDecodeError, ValidationError) as exc:
        raise AnalysisServiceError(
            f"Live AI analysis failed ({provider}): {exc}"
        ) from exc

    verified_payload = _ensure_verbatim_quotes(payload, original_request)
    return AnalysisResult(
        payload=verified_payload,
        analysis_mode="live_ai",
        mode_label=f"Live AI Analysis ({provider.upper()} · {model_name})",
        provider_name=f"{provider}:{model_name}",
        suggested_title=_derive_title(title, original_request),
    )
