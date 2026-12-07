import { AlertCircle, ArrowLeft, Loader2, ShieldAlert, Sparkles } from 'lucide-react'
import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'

const SAMPLE_REQUESTS = [
  {
    label: 'Clinic Booking Redesign',
    title: 'Dental Clinic Website & Booking Portal',
    clientName: 'SmileCare Dental Group',
    text: `Hi team, we need a modern website redesign for our dental clinic ASAP. Patients should be able to book appointments online and pay consultation fees via checkout. We also want a simple admin dashboard for our reception staff to manage slots, and maybe integrate with our WhatsApp reminders or CRM later. Needs to look clean and trustworthy on mobile too.`,
  },
  {
    label: 'B2B Logistics MVP',
    title: 'Vendor Dispatch & Tracking Web App',
    clientName: 'SwiftHaul Logistics',
    text: `We are looking to build a smart web platform for our dispatch operations and vendor portal. Vendors need login accounts to upload delivery documents and invoices, and our ops team wants live analytics and automated alerts when shipments delay. Looking for something scalable and user-friendly soon, budget is flexible depending on what you propose.`,
  },
  {
    label: 'D2C Storefront Launch',
    title: 'Artisan Skincare E-commerce Store',
    clientName: 'Veda Botanicals',
    text: `Want an e-commerce store to sell around 40 skincare products with search, filters, cart, and Razorpay payments. We want AI product recommendations or something like a skin quiz to make it feel fresh. Please share how fast you can launch and what you need from us.`,
  },
]

export function NewRequestPage() {
  const { health } = useAuth()
  const navigate = useNavigate()

  const [title, setTitle] = useState('')
  const [clientName, setClientName] = useState('')
  const [originalRequest, setOriginalRequest] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const charCount = originalRequest.trim().length
  const wordCount = originalRequest.trim() ? originalRequest.trim().split(/\s+/).length : 0

  function applySample(sample: (typeof SAMPLE_REQUESTS)[number]) {
    setTitle(sample.title)
    setClientName(sample.clientName)
    setOriginalRequest(sample.text)
    setError(null)
  }

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    const trimmed = originalRequest.trim()
    if (trimmed.length < 20) {
      setError(
        'Please paste a client project request of at least 20 characters before running analysis.',
      )
      return
    }
    if (trimmed.split(/\s+/).length < 4) {
      setError('Please include at least 4 words from the client request so we can analyze it.')
      return
    }

    setSubmitting(true)
    try {
      const created = await api.analyzeRequest({
        title: title.trim(),
        client_name: clientName.trim(),
        original_request: trimmed,
      })
      navigate(`/briefs/${created.id}/analysis`)
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Analysis failed due to an unexpected network error. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AppShell>
      <div className="mb-5 flex items-center justify-between">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        {health && <StatusBadge status={health.analysis_mode} />}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Form */}
        <div className="lg:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-navy-900">New Project Request</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Paste the client&apos;s raw message, email, or call notes below. BriefReady
                  preserves the exact wording and flags every ambiguity without inventing details.
                </p>
              </div>
            </div>

            {health && (
              <div
                className={`mt-5 rounded-xl border px-4 py-3 text-xs ${
                  health.analysis_mode === 'live_ai'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-brand-200 bg-brand-50 text-brand-900'
                }`}
              >
                <strong>Analysis Engine:</strong> {health.mode_label}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleAnalyze} className="mt-6 space-y-5" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="project-title"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Project Title <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="project-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Auto-derived if left blank"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="client-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Client Name <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Marked 'To Be Confirmed' if blank"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="raw-request"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Raw Client Project Request <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-xs text-slate-500">
                    {wordCount} words · {charCount} chars
                  </span>
                </div>
                <textarea
                  id="raw-request"
                  rows={9}
                  required
                  value={originalRequest}
                  onChange={(e) => setOriginalRequest(e.target.value)}
                  placeholder="Paste the client's email, WhatsApp message, Slack brief, or discovery transcript here..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-4 text-sm leading-relaxed text-navy-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Minimum 20 characters. Your original text is saved verbatim for evidence tracing.
                </p>
              </div>

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={() => {
                    setTitle('')
                    setClientName('')
                    setOriginalRequest('')
                    setError(null)
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Clear Form
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60 transition-colors"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing Request...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Analyze Request &amp; Generate Brief
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right Sidebar: Sample Requests & Guardrails */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-sm font-bold text-navy-900">Try a Sample Vague Request</h2>
            <p className="mt-1 text-xs text-slate-500">
              Load a realistic unstructured client inquiry to test the end-to-end clarification
              workflow immediately.
            </p>
            <div className="mt-4 space-y-2.5">
              {SAMPLE_REQUESTS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => applySample(sample)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-left hover:border-brand-300 hover:bg-brand-50/40 transition-colors"
                >
                  <div className="text-xs font-semibold text-navy-900">{sample.label}</div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{sample.text}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-navy-900 p-5 text-white shadow-card">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldAlert className="h-4 w-4 text-brand-200" />
              <span>Evidence-First Guardrails</span>
            </div>
            <ul className="mt-3 space-y-2 text-xs text-slate-300 leading-relaxed">
              <li>• Original request text is preserved verbatim alongside every insight.</li>
              <li>• Confirmed &amp; unclear points cite exact phrases from the request.</li>
              <li>• Missing timeline, budget, roles, or specs are marked &ldquo;To Be Confirmed&rdquo;.</li>
              <li>• Never fabricates unrequested client scope.</li>
            </ul>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
