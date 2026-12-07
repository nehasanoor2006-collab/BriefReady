import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileSearch,
  HelpCircle,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'
import { formatRelativeDate } from '../lib/formatters'
import type { BriefStatus, BriefSummary } from '../types'

export function DashboardPage() {
  const { user, health } = useAuth()
  const [briefs, setBriefs] = useState<BriefSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | BriefStatus>('ALL')
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const loadBriefs = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await api.listBriefs()
      setBriefs(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load briefs.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadBriefs()
  }, [loadBriefs])

  async function handleDelete(id: number, title: string) {
    const confirmed = window.confirm(`Delete "${title}"? This action cannot be undone.`)
    if (!confirmed) return
    setDeletingId(id)
    try {
      await api.deleteBrief(id)
      setBriefs((prev) => prev.filter((item) => item.id !== id))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete brief.')
    } finally {
      setDeletingId(null)
    }
  }

  const filteredBriefs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return briefs.filter((brief) => {
      const matchesStatus = statusFilter === 'ALL' || brief.status === statusFilter
      const matchesQuery =
        !q ||
        brief.title.toLowerCase().includes(q) ||
        brief.client_name.toLowerCase().includes(q)
      return matchesStatus && matchesQuery
    })
  }, [briefs, searchQuery, statusFilter])

  const stats = useMemo(() => {
    const total = briefs.length
    const needsClarification = briefs.filter((b) => b.status === 'Needs Clarification').length
    const ready = briefs.filter((b) => b.status === 'Ready').length
    const totalQuestions = briefs.reduce((acc, b) => acc + b.questions_count, 0)
    return { total, needsClarification, ready, totalQuestions }
  }, [briefs])

  return (
    <AppShell>
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
            Client Briefs Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Welcome, <span className="font-semibold text-navy-800">{user?.full_name}</span>.
            Review requirement clarity, open client questions, and sign-off readiness.
          </p>
        </div>

        <Link
          to="/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          New Brief
        </Link>
      </div>

      {/* Mode Notice */}
      {health && (
        <div
          className={`mt-5 flex flex-col gap-2 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${
            health.analysis_mode === 'live_ai'
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
              : 'border-brand-200 bg-brand-50/70 text-navy-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <StatusBadge status={health.analysis_mode} />
            <span className="font-medium">{health.mode_label}</span>
          </div>
          {health.analysis_mode === 'demo' && (
            <span className="text-xs text-slate-600">
              Add <code className="rounded bg-white px-1.5 py-0.5 font-mono">OPENAI_API_KEY</code>{' '}
              or <code className="rounded bg-white px-1.5 py-0.5 font-mono">GEMINI_API_KEY</code> in{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono">backend/.env</code> to
              enable live LLM analysis.
            </span>
          )}
        </div>
      )}

      {/* KPI Cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Briefs
            </span>
            <ClipboardList className="h-4 w-4 text-navy-700" />
          </div>
          <p className="mt-2 text-3xl font-bold text-navy-900">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Needs Clarification
            </span>
            <AlertCircle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-navy-900">{stats.needsClarification}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Ready for Build
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-navy-900">{stats.ready}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Clarification Questions
            </span>
            <HelpCircle className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-navy-900">{stats.totalQuestions}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by project title or client name..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-navy-900 placeholder:text-slate-400 focus:border-brand-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'Needs Clarification', 'In Review', 'Ready'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === status
                  ? 'bg-navy-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {status === 'ALL' ? 'All Statuses' : status}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadBriefs()}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Briefs List */}
      <div className="mt-6">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 shadow-card">
            Loading your project briefs...
          </div>
        ) : filteredBriefs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-card">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <FileSearch className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-navy-900">
              {briefs.length === 0 ? 'No project briefs yet' : 'No matching briefs'}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
              {briefs.length === 0
                ? 'Paste a vague client email, chat message, or discovery note to extract confirmed requirements, gaps, client questions, and an editable brief.'
                : 'Try adjusting your search text or status filter.'}
            </p>
            <Link
              to="/new"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Create Your First Brief
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filteredBriefs.map((brief) => (
              <div
                key={brief.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card hover:border-brand-200 transition-all"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-navy-900">{brief.title}</h2>
                      <StatusBadge status={brief.status} />
                      <StatusBadge status={brief.analysis_mode} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>
                        Client:{' '}
                        <strong className="font-medium text-slate-700">{brief.client_name}</strong>
                      </span>
                      <span>Updated {formatRelativeDate(brief.updated_at)}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1 text-xs">
                      <span className="rounded-md bg-emerald-50 px-2 py-1 font-medium text-emerald-700">
                        {brief.confirmed_count} Confirmed
                      </span>
                      <span className="rounded-md bg-amber-50 px-2 py-1 font-medium text-amber-800">
                        {brief.unclear_count} Unclear
                      </span>
                      <span className="rounded-md bg-rose-50 px-2 py-1 font-medium text-rose-700">
                        {brief.missing_count} Missing / TBC
                      </span>
                      <span className="rounded-md bg-brand-50 px-2 py-1 font-medium text-brand-700">
                        {brief.questions_count} Questions
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-700">
                        {brief.deliverables_count} Deliverables
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/briefs/${brief.id}/analysis`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors"
                    >
                      <FileSearch className="h-3.5 w-3.5" />
                      Analysis Results
                    </Link>
                    <Link
                      to={`/briefs/${brief.id}/editor`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Brief Editor
                    </Link>
                    <button
                      type="button"
                      disabled={deletingId === brief.id}
                      onClick={() => void handleDelete(brief.id, brief.title)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-50 transition-colors"
                      title="Delete brief"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {deletingId === brief.id ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}
