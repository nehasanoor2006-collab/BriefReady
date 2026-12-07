import { AlertCircle, CheckCircle2, Eye, EyeOff, FileText, ShieldCheck, Sparkles } from 'lucide-react'
import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'

interface AuthPageProps {
  mode: 'login' | 'signup'
}

export function AuthPage({ mode }: AuthPageProps) {
  const { login, signup, health } = useAuth()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [company, setCompany] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const isSignup = mode === 'signup'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid work email address.')
      return
    }
    if (isSignup && fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).')
      return
    }
    if (password.length < (isSignup ? 6 : 1)) {
      setError(
        isSignup
          ? 'Password must be at least 6 characters long.'
          : 'Please enter your password.',
      )
      return
    }

    setSubmitting(true)
    try {
      if (isSignup) {
        await signup({
          full_name: fullName.trim(),
          email: trimmedEmail,
          password,
          company: company.trim(),
        })
      } else {
        await login(trimmedEmail, password)
      }
      navigate('/dashboard')
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Authentication failed. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-12">
      {/* Left Brand Panel */}
      <div className="bg-navy-900 text-white px-6 py-10 sm:px-10 lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight">
                Brief<span className="text-brand-200">Ready</span>
              </span>
              <p className="text-xs text-slate-400">CodeAstra India 2026</p>
            </div>
          </div>

          <h1 className="mt-10 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Turn vague client messages into{' '}
            <span className="text-brand-200">evidence-backed</span> project briefs.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Paste any messy email, WhatsApp note, or discovery call summary. BriefReady separates
            what is confirmed from what is ambiguous, quotes exact client phrases, and never
            invents missing requirements.
          </p>

          <ul className="mt-8 space-y-4 text-sm text-slate-200">
            <li className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-200" />
              <span>
                Confirmed vs. Unclear vs. Missing requirements with{' '}
                <strong className="text-white">To Be Confirmed</strong> safeguards
              </span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-200" />
              <span>Verbatim phrases quoted from the client request as audit evidence</span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-200" />
              <span>Prioritized client questions, deliverables checklist &amp; editable brief</span>
            </li>
          </ul>
        </div>

        <div className="mt-10 rounded-xl border border-slate-700/80 bg-navy-800/80 p-4 text-xs text-slate-300">
          <div className="flex items-center gap-2 font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-brand-200" />
            <span>
              {health?.analysis_mode === 'live_ai'
                ? 'Secure Live AI Backend Connected'
                : 'Honest Demo Mode Available'}
            </span>
          </div>
          <p className="mt-1 text-slate-400">
            {health?.mode_label ??
              'API keys stay strictly on the FastAPI backend. Deterministic demo mode runs when no key is configured.'}
          </p>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex items-center justify-center px-6 py-12 sm:px-10 lg:col-span-7 bg-slate-50">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-elevated">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-navy-900">
                {isSignup ? 'Create your workspace' : 'Welcome back'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {isSignup
                  ? 'Start clarifying client requirements in seconds.'
                  : 'Sign in to access your project briefs and analyses.'}
              </p>
            </div>
            <div className="hidden sm:flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <Sparkles className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-medium">
            <Link
              to="/login"
              className={`rounded-lg py-2 text-center transition-all ${
                !isSignup
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Sign in
            </Link>
            <Link
              to="/signup"
              className={`rounded-lg py-2 text-center transition-all ${
                isSignup
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Create account
            </Link>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {isSignup && (
              <>
                <div>
                  <label
                    htmlFor="full_name"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Full name
                  </label>
                  <input
                    id="full_name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Priya Sharma"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="company"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Agency or team <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="company"
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Astra Digital Studio"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Work email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSignup ? 'Minimum 6 characters' : 'Enter your password'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-navy-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:opacity-60 transition-colors"
            >
              {submitting
                ? isSignup
                  ? 'Creating workspace...'
                  : 'Signing in...'
                : isSignup
                  ? 'Create BriefReady Account'
                  : 'Sign In to BriefReady'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            {isSignup ? 'Already have an account?' : 'New to BriefReady?'}{' '}
            <Link
              to={isSignup ? '/login' : '/signup'}
              className="font-semibold text-brand-600 hover:text-brand-700"
            >
              {isSignup ? 'Sign in here' : 'Create a free account'}
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
