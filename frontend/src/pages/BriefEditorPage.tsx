import {
  ArrowLeft,
  Download,
  FileSearch,
  Loader2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { CopyButton } from '../components/CopyButton'
import { StatusBadge } from '../components/StatusBadge'
import { api, ApiError } from '../lib/api'
import {
  formatProjectBriefMarkdown,
  formatQuestionsText,
  formatRelativeDate,
} from '../lib/formatters'
import type { BriefRecord, BriefStatus, EditableProjectBrief } from '../types'

function EditableStringList({
  label,
  items,
  placeholder,
  onChange,
}: {
  label: string
  items: string[]
  placeholder: string
  onChange: (next: string[]) => void
}) {
  const [draft, setDraft] = useState('')

  function handleAdd() {
    const trimmed = draft.trim()
    if (!trimmed) return
    onChange([...items, trimmed])
    setDraft('')
  }

  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
        {label}
      </label>
      <div className="mt-2 space-y-2">
        {items.map((item, idx) => (
          <div key={`${label}-${idx}`} className="flex items-center gap-2">
            <input
              type="text"
              value={item}
              onChange={(e) =>
                onChange(items.map((val, i) => (i === idx ? e.target.value : val)))
              }
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-navy-900 focus:border-brand-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              title="Remove item"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleAdd()
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-navy-900 placeholder:text-slate-400 focus:border-brand-600 focus:bg-white focus:outline-none"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>
    </div>
  )
}

export function BriefEditorPage() {
  const { id } = useParams<{ id: string }>()
  const briefId = Number(id)

  const [brief, setBrief] = useState<BriefRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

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
      setError(err instanceof ApiError ? err.message : 'Unable to load project brief.')
    } finally {
      setLoading(false)
    }
  }, [briefId])

  useEffect(() => {
    void loadBrief()
  }, [loadBrief])

  function updateField(updater: (prev: BriefRecord) => BriefRecord) {
    setBrief((prev) => (prev ? updater(prev) : prev))
    setDirty(true)
    setSavedMsg(null)
  }

  function updateProjectBrief<K extends keyof EditableProjectBrief>(
    key: K,
    value: EditableProjectBrief[K],
  ) {
    updateField((prev) => ({
      ...prev,
      project_brief: {
        ...prev.project_brief,
        [key]: value,
      },
    }))
  }

  async function handleSave() {
    if (!brief) return
    if (!brief.title.trim()) {
      setError('Project title cannot be empty.')
      return
    }
    setSaving(true)
    setError(null)
    setSavedMsg(null)
    try {
      const updated = await api.updateBrief(brief.id, {
        title: brief.title.trim(),
        client_name: brief.client_name.trim() || 'To Be Confirmed',
        status: brief.status,
        project_brief: brief.project_brief,
        deliverables_checklist: brief.deliverables_checklist,
      })
      setBrief(updated)
      setDirty(false)
      setSavedMsg('Project brief saved to workspace.')
      window.setTimeout(() => setSavedMsg(null), 2500)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save brief.')
    } finally {
      setSaving(false)
    }
  }

  function handleDownloadMarkdown() {
    if (!brief) return
    const md = formatProjectBriefMarkdown(brief)
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    const slug = brief.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    anchor.download = `${slug || 'project-brief'}.md`
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <AppShell>
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 shadow-card">
          Loading brief editor...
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

  const markdownPreview = formatProjectBriefMarkdown(brief)

  return (
    <AppShell>
      {/* Top Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-3 text-xs font-semibold text-slate-500">
            <Link to="/dashboard" className="hover:text-navy-900 inline-flex items-center gap-1">
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
            <span>/</span>
            <Link
              to={`/briefs/${brief.id}/analysis`}
              className="hover:text-navy-900 inline-flex items-center gap-1"
            >
              <FileSearch className="h-3.5 w-3.5" />
              Analysis Results
            </Link>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-navy-900">Brief Editor</h1>
            <StatusBadge status={brief.status} />
            <StatusBadge status={brief.analysis_mode} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Last saved {formatRelativeDate(brief.updated_at)} · Edit any section or copy ready-to-share Markdown.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={formatQuestionsText(brief)} label="Copy Questions" />
          <CopyButton text={markdownPreview} label="Copy Brief (Markdown)" variant="secondary" />
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-navy-800 hover:bg-slate-50 shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            Export .md
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !dirty}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50 transition-colors"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {dirty ? 'Save Brief' : 'All Saved'}
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {savedMsg}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Split Editor & Live Markdown Preview */}
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Editable Form */}
        <div className="space-y-6 xl:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-5">
            <h2 className="text-base font-bold text-navy-900 border-b border-slate-100 pb-3">
              Brief Metadata &amp; Summary
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Project Title
                </label>
                <input
                  type="text"
                  value={brief.title}
                  onChange={(e) =>
                    updateField((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-navy-900 focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Brief Status
                </label>
                <select
                  value={brief.status}
                  onChange={(e) =>
                    updateField((prev) => ({
                      ...prev,
                      status: e.target.value as BriefStatus,
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-navy-900 focus:border-brand-600 focus:outline-none"
                >
                  <option value="Needs Clarification">Needs Clarification</option>
                  <option value="In Review">In Review</option>
                  <option value="Ready">Ready</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Client Name
                </label>
                <input
                  type="text"
                  value={brief.client_name}
                  onChange={(e) =>
                    updateField((prev) => ({ ...prev, client_name: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-navy-900 focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Target Users
                </label>
                <input
                  type="text"
                  value={brief.project_brief.target_users}
                  onChange={(e) => updateProjectBrief('target_users', e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-navy-900 focus:border-brand-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Timeline Estimate
                </label>
                <input
                  type="text"
                  value={brief.project_brief.timeline_estimate}
                  onChange={(e) => updateProjectBrief('timeline_estimate', e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-navy-900 focus:border-brand-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Budget Estimate
                </label>
                <input
                  type="text"
                  value={brief.project_brief.budget_estimate}
                  onChange={(e) => updateProjectBrief('budget_estimate', e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-navy-900 focus:border-brand-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Project Summary
              </label>
              <textarea
                rows={4}
                value={brief.project_brief.project_summary}
                onChange={(e) => updateProjectBrief('project_summary', e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 p-3.5 text-sm leading-relaxed text-navy-900 focus:border-brand-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-6">
            <h2 className="text-base font-bold text-navy-900 border-b border-slate-100 pb-3">
              Scope, Unconfirmed Items &amp; Next Steps
            </h2>

            <EditableStringList
              label="Client Goals"
              items={brief.project_brief.client_goals}
              placeholder="Add confirmed client goal..."
              onChange={(next) => updateProjectBrief('client_goals', next)}
            />

            <EditableStringList
              label="Confirmed Scope"
              items={brief.project_brief.confirmed_scope}
              placeholder="Add confirmed scope item..."
              onChange={(next) => updateProjectBrief('confirmed_scope', next)}
            />

            <EditableStringList
              label="Unconfirmed / Out-of-Scope (To Be Confirmed)"
              items={brief.project_brief.out_of_scope_or_unconfirmed}
              placeholder="Add unresolved item marked To Be Confirmed..."
              onChange={(next) => updateProjectBrief('out_of_scope_or_unconfirmed', next)}
            />

            <EditableStringList
              label="Technical Constraints"
              items={brief.project_brief.technical_constraints}
              placeholder="Add stack, hosting, or compliance constraint..."
              onChange={(next) => updateProjectBrief('technical_constraints', next)}
            />

            <EditableStringList
              label="Assumptions &amp; Delivery Risks"
              items={brief.project_brief.assumptions_and_risks}
              placeholder="Add risk or assumption..."
              onChange={(next) => updateProjectBrief('assumptions_and_risks', next)}
            />

            <EditableStringList
              label="Next Steps"
              items={brief.project_brief.next_steps}
              placeholder="Add next action step..."
              onChange={(next) => updateProjectBrief('next_steps', next)}
            />
          </div>
        </div>

        {/* Live Shareable Brief Preview */}
        <div className="xl:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card xl:sticky xl:top-20">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-navy-900">
                  Live Shareable Brief (Markdown)
                </h2>
                <p className="text-xs text-slate-500">
                  Updates live as you edit — ready to paste into Notion, Linear, or email.
                </p>
              </div>
              <CopyButton text={markdownPreview} label="Copy" variant="primary" />
            </div>

            <pre className="mt-4 max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
              {markdownPreview}
            </pre>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
