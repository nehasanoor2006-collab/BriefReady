import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileText,
  HelpCircle,
  ListChecks,
  Loader2,
  Plus,
  Quote,
  Save,
  Trash2,
} from 'lucide-react'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { CopyButton } from '../components/CopyButton'
import { StatusBadge } from '../components/StatusBadge'
import { api, ApiError } from '../lib/api'
import {
  formatConfirmedText,
  formatDeliverablesText,
  formatMissingText,
  formatProjectBriefMarkdown,
  formatQuestionsText,
  formatRelativeDate,
  formatUnclearText,
} from '../lib/formatters'
import type { BriefRecord, BriefStatus } from '../types'

function HighlightedOriginalText({
  text,
  quotes,
  activeQuote,
}: {
  text: string
  quotes: string[]
  activeQuote: string | null
}) {
  const uniqueQuotes = useMemo(() => {
    const clean = quotes
      .map((q) => q.trim())
      .filter((q) => q.length >= 6 && text.toLowerCase().includes(q.toLowerCase()))
    return Array.from(new Set(clean)).sort((a, b) => b.length - a.length)
  }, [text, quotes])

  if (uniqueQuotes.length === 0) {
    return <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{text}</p>
  }

  // Build non-overlapping segments for clean highlighting
  const lower = text.toLowerCase()
  const spans: Array<{ start: number; end: number; quote: string }> = []
  for (const q of uniqueQuotes) {
    let searchFrom = 0
    const qLower = q.toLowerCase()
    while (searchFrom < lower.length) {
      const idx = lower.indexOf(qLower, searchFrom)
      if (idx === -1) break
      const end = idx + q.length
      const overlaps = spans.some((s) => !(end <= s.start || idx >= s.end))
      if (!overlaps) {
        spans.push({ start: idx, end, quote: text.slice(idx, end) })
      }
      searchFrom = end
    }
  }
  spans.sort((a, b) => a.start - b.start)

  const parts: React.ReactNode[] = []
  let cursor = 0
  spans.forEach((span, index) => {
    if (span.start > cursor) {
      parts.push(<span key={`t-${index}`}>{text.slice(cursor, span.start)}</span>)
    }
    const isActive =
      activeQuote && span.quote.toLowerCase() === activeQuote.trim().toLowerCase()
    parts.push(
      <mark
        key={`m-${index}`}
        className={`rounded px-1 py-0.5 transition-colors ${
          isActive
            ? 'bg-brand-600 text-white font-medium'
            : 'bg-brand-100 text-navy-900'
        }`}
      >
        {span.quote}
      </mark>,
    )
    cursor = span.end
  })
  if (cursor < text.length) {
    parts.push(<span key="tail">{text.slice(cursor)}</span>)
  }

  return <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{parts}</p>
}

export function AnalysisResultsPage() {
  const { id } = useParams<{ id: string }>()
  const briefId = Number(id)

  const [brief, setBrief] = useState<BriefRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveNotice, setSaveNotice] = useState<string | null>(null)
  const [activeQuote, setActiveQuote] = useState<string | null>(null)
  const [newDeliverableTitle, setNewDeliverableTitle] = useState('')

  const loadBrief = useCallback(async () => {
    if (!briefId || Number.isNaN(briefId)) {
      setError('Invalid brief identifier.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const data = await api.getBrief(briefId)
      setBrief(data)
      setDirty(false)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load analysis.')
    } finally {
      setLoading(false)
    }
  }, [briefId])

  useEffect(() => {
    void loadBrief()
  }, [loadBrief])

  async function handleSave() {
    if (!brief) return
    setSaving(true)
    setError(null)
    setSaveNotice(null)
    try {
      const updated = await api.updateBrief(brief.id, {
        status: brief.status,
        confirmed_requirements: brief.confirmed_requirements,
        unclear_requirements: brief.unclear_requirements,
        missing_information: brief.missing_information,
        clarification_questions: brief.clarification_questions,
        deliverables_checklist: brief.deliverables_checklist,
      })
      setBrief(updated)
      setDirty(false)
      setSaveNotice('Changes saved.')
      window.setTimeout(() => setSaveNotice(null), 2500)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save changes.')
    } finally {
      setSaving(false)
    }
  }

  function updateBriefState(updater: (prev: BriefRecord) => BriefRecord) {
    setBrief((prev) => (prev ? updater(prev) : prev))
    setDirty(true)
    setSaveNotice(null)
  }

  function addDeliverable() {
    const trimmed = newDeliverableTitle.trim()
    if (!trimmed) return
    updateBriefState((prev) => ({
      ...prev,
      deliverables_checklist: [
        ...prev.deliverables_checklist,
        {
          id: `del-${Date.now()}`,
          title: trimmed,
          description: 'Added by team during requirement review.',
          completed: false,
          status_note: 'To Be Confirmed',
        },
      ],
    }))
    setNewDeliverableTitle('')
  }

  if (loading) {
    return (
      <AppShell>
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 shadow-card">
          Loading analysis results...
        </div>
      </AppShell>
    )
  }

  if (!brief) {
    return (
      <AppShell>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          <p className="font-semibold">{error ?? 'Brief not found.'}</p>
          <Link to="/dashboard" className="mt-3 inline-block font-semibold underline">
            Return to Dashboard
          </Link>
        </div>
      </AppShell>
    )
  }

  const allEvidenceStrings = [
    ...brief.confirmed_requirements.map((c) => c.evidence_quote),
    ...brief.unclear_requirements.map((u) => u.evidence_quote),
  ]

  return (
    <AppShell>
      {/* Breadcrumb & Primary Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-navy-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-navy-900">{brief.title}</h1>
            <StatusBadge status={brief.status} />
            <StatusBadge status={brief.analysis_mode} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Client: <strong className="text-slate-700">{brief.client_name}</strong> · Updated{' '}
            {formatRelativeDate(brief.updated_at)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Brief Status"
            value={brief.status}
            onChange={(e) =>
              updateBriefState((prev) => ({
                ...prev,
                status: e.target.value as BriefStatus,
              }))
            }
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy-900 focus:border-brand-600 focus:outline-none"
          >
            <option value="Needs Clarification">Needs Clarification</option>
            <option value="In Review">In Review</option>
            <option value="Ready">Ready</option>
          </select>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !dirty}
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-45 transition-colors"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {dirty ? 'Save Edits' : 'Saved'}
          </button>

          <CopyButton
            text={formatProjectBriefMarkdown(brief)}
            label="Copy Full Brief"
            variant="secondary"
          />

          <Link
            to={`/briefs/${brief.id}/editor`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 transition-colors"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Open Brief Editor
          </Link>
        </div>
      </div>

      {/* Mode Transparency Banner */}
      <div
        className={`mt-5 rounded-xl border px-4 py-3 text-xs flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between ${
          brief.analysis_mode === 'live_ai'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : 'border-brand-200 bg-brand-50 text-navy-900'
        }`}
      >
        <div>
          <strong>Source Mode:</strong> {brief.mode_label}
        </div>
        {saveNotice && <span className="font-semibold text-emerald-700">{saveNotice}</span>}
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Two-Column Layout: Preserved Original Request + Analysis Cards */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Sticky Column: Original Request & Evidence Quotes */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-navy-900" />
                <h2 className="text-sm font-bold text-navy-900">
                  Original Client Request
                </h2>
              </div>
              <CopyButton text={brief.original_request} label="Copy" variant="subtle" />
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Preserved verbatim. Highlighted spans correspond to quoted evidence.
            </p>
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <HighlightedOriginalText
                text={brief.original_request}
                quotes={allEvidenceStrings}
                activeQuote={activeQuote}
              />
            </div>

            {/* Evidence Quotes List */}
            <div className="mt-5 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-navy-900">
                  <Quote className="h-3.5 w-3.5 text-brand-600" />
                  <span>Evidence Quotes ({brief.evidence_quotes.length})</span>
                </div>
              </div>
              <div className="mt-3 space-y-2 max-h-64 overflow-y-auto pr-1">
                {brief.evidence_quotes.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onMouseEnter={() => setActiveQuote(ev.quote)}
                    onMouseLeave={() => setActiveQuote(null)}
                    onClick={() =>
                      setActiveQuote((prev) => (prev === ev.quote ? null : ev.quote))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-left hover:border-brand-300 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-navy-800">
                        {ev.linked_to}
                      </span>
                      <StatusBadge status={ev.classification} />
                    </div>
                    <p className="mt-1 text-xs italic text-slate-600">&ldquo;{ev.quote}&rdquo;</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: 1. Confirmed, 2. Unclear, 3. Missing, 4. Questions, 5. Deliverables */}
        <div className="space-y-6 lg:col-span-8">
          {/* 1. Confirmed Requirements */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    1. Confirmed Requirements ({brief.confirmed_requirements.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Explicitly stated in the client&apos;s request with verbatim evidence.
                  </p>
                </div>
              </div>
              <CopyButton
                text={formatConfirmedText(brief)}
                label="Copy Confirmed"
              />
            </div>

            <div className="mt-4 space-y-3">
              {brief.confirmed_requirements.map((item, idx) => (
                <div
                  key={item.id}
                  onMouseEnter={() => setActiveQuote(item.evidence_quote)}
                  onMouseLeave={() => setActiveQuote(null)}
                  className="rounded-xl border border-emerald-100 bg-emerald-50/30 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) =>
                        updateBriefState((prev) => ({
                          ...prev,
                          confirmed_requirements: prev.confirmed_requirements.map((c, i) =>
                            i === idx ? { ...c, title: e.target.value } : c,
                          ),
                        }))
                      }
                      className="flex-1 bg-transparent text-sm font-bold text-navy-900 focus:outline-none focus:underline"
                    />
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                        {item.category}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={item.description}
                    onChange={(e) =>
                      updateBriefState((prev) => ({
                        ...prev,
                        confirmed_requirements: prev.confirmed_requirements.map((c, i) =>
                          i === idx ? { ...c, description: e.target.value } : c,
                        ),
                      }))
                    }
                    className="mt-2 w-full rounded-lg border border-transparent bg-white/70 px-2.5 py-1.5 text-xs text-slate-700 focus:border-brand-400 focus:bg-white focus:outline-none"
                  />
                  <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-600">
                    <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
                    <span className="italic">Evidence: &ldquo;{item.evidence_quote}&rdquo;</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Unclear Requirements */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    2. Unclear Requirements ({brief.unclear_requirements.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Vague or subjective terms flagged as To Be Confirmed until clarified.
                  </p>
                </div>
              </div>
              <CopyButton text={formatUnclearText(brief)} label="Copy Unclear" />
            </div>

            <div className="mt-4 space-y-3">
              {brief.unclear_requirements.map((item, idx) => (
                <div
                  key={item.id}
                  onMouseEnter={() => setActiveQuote(item.evidence_quote)}
                  onMouseLeave={() => setActiveQuote(null)}
                  className="rounded-xl border border-amber-200/80 bg-amber-50/35 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-navy-900">{item.title}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-700">{item.ambiguity_reason}</p>
                  <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-600">
                    <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
                    <span className="italic">Evidence: &ldquo;{item.evidence_quote}&rdquo;</span>
                  </div>
                  <div className="mt-3 flex flex-col gap-1 sm:flex-row sm:items-center">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 sm:w-32">
                      Resolution:
                    </span>
                    <input
                      type="text"
                      value={item.resolution_status}
                      onChange={(e) =>
                        updateBriefState((prev) => ({
                          ...prev,
                          unclear_requirements: prev.unclear_requirements.map((u, i) =>
                            i === idx ? { ...u, resolution_status: e.target.value } : u,
                          ),
                        }))
                      }
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-navy-900 focus:border-brand-500 focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 3. Missing Information */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <HelpCircle className="h-5 w-5 text-rose-600" />
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    3. Missing Information ({brief.missing_information.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Critical project parameters omitted from the request — never guessed.
                  </p>
                </div>
              </div>
              <CopyButton text={formatMissingText(brief)} label="Copy Missing Info" />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {brief.missing_information.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-navy-900">{item.topic}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">{item.why_needed}</p>
                  <div className="mt-3">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Current Value
                    </label>
                    <input
                      type="text"
                      value={item.current_value}
                      onChange={(e) =>
                        updateBriefState((prev) => ({
                          ...prev,
                          missing_information: prev.missing_information.map((m, i) =>
                            i === idx ? { ...m, current_value: e.target.value } : m,
                          ),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-navy-900 focus:border-brand-500 focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Prioritised Clarification Questions */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <HelpCircle className="h-5 w-5 text-brand-600" />
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    4. Prioritised Client Clarification Questions (
                    {brief.clarification_questions.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Ready to copy into an email or call agenda, ranked High → Low priority.
                  </p>
                </div>
              </div>
              <CopyButton
                text={formatQuestionsText(brief)}
                label="Copy Client Questions"
                variant="primary"
              />
            </div>

            <div className="mt-4 space-y-3">
              {brief.clarification_questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={q.priority} />
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {q.target_topic}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          q.answered
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {q.answered ? 'Answered' : 'Needs Answer'}
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={q.answered}
                          onChange={(e) =>
                            updateBriefState((prev) => ({
                              ...prev,
                              clarification_questions: prev.clarification_questions.map(
                                (item, i) =>
                                  i === idx ? { ...item, answered: e.target.checked } : item,
                              ),
                            }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        />
                        {q.answered ? 'Resolved' : 'Mark resolved'}
                      </label>
                    </div>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-navy-900">{q.question}</p>
                  <p className="mt-1 text-xs text-slate-500">{q.reason}</p>
                  <div className="mt-3">
                    <input
                      type="text"
                      value={q.client_answer}
                      placeholder="To Be Confirmed"
                      onChange={(e) =>
                        updateBriefState((prev) => ({
                          ...prev,
                          clarification_questions: prev.clarification_questions.map((item, i) =>
                            i === idx ? { ...item, client_answer: e.target.value } : item,
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-navy-900 focus:border-brand-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 5. Deliverables Checklist */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <ListChecks className="h-5 w-5 text-navy-900" />
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    5. Deliverables Checklist ({brief.deliverables_checklist.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Track concrete deliverables grounded strictly in the client brief.
                  </p>
                </div>
              </div>
              <CopyButton text={formatDeliverablesText(brief)} label="Copy Checklist" />
            </div>

            <div className="mt-4 space-y-2.5">
              {brief.deliverables_checklist.map((del, idx) => (
                <div
                  key={del.id}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                >
                  <input
                    type="checkbox"
                    checked={del.completed}
                    onChange={(e) =>
                      updateBriefState((prev) => ({
                        ...prev,
                        deliverables_checklist: prev.deliverables_checklist.map((item, i) =>
                          i === idx ? { ...item, completed: e.target.checked } : item,
                        ),
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={del.title}
                        onChange={(e) =>
                          updateBriefState((prev) => ({
                            ...prev,
                            deliverables_checklist: prev.deliverables_checklist.map((item, i) =>
                              i === idx ? { ...item, title: e.target.value } : item,
                            ),
                          }))
                        }
                        className={`flex-1 bg-transparent text-sm font-semibold focus:outline-none ${
                          del.completed ? 'line-through text-slate-400' : 'text-navy-900'
                        }`}
                      />
                      <StatusBadge status={del.status_note} />
                    </div>
                    <input
                      type="text"
                      value={del.description}
                      onChange={(e) =>
                        updateBriefState((prev) => ({
                          ...prev,
                          deliverables_checklist: prev.deliverables_checklist.map((item, i) =>
                            i === idx ? { ...item, description: e.target.value } : item,
                          ),
                        }))
                      }
                      className="mt-1 w-full bg-transparent text-xs text-slate-600 focus:outline-none focus:underline"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateBriefState((prev) => ({
                        ...prev,
                        deliverables_checklist: prev.deliverables_checklist.filter(
                          (_, i) => i !== idx,
                        ),
                      }))
                    }
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Remove deliverable"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-4 flex gap-2">
              <input
                type="text"
                value={newDeliverableTitle}
                onChange={(e) => setNewDeliverableTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addDeliverable()
                  }
                }}
                placeholder="Add another deliverable item..."
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-navy-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={addDeliverable}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  )
}
