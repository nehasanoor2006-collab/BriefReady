export type BriefStatus = 'Needs Clarification' | 'In Review' | 'Ready'
export type AnalysisMode = 'live_ai' | 'demo'

export interface User {
  id: number
  full_name: string
  email: string
  company: string
  created_at: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}

export interface HealthStatus {
  status: string
  analysis_mode: AnalysisMode
  mode_label: string
  provider: string
}

export interface ConfirmedRequirement {
  id: string
  title: string
  description: string
  evidence_quote: string
  category: string
  status: 'Confirmed'
}

export interface UnclearRequirement {
  id: string
  title: string
  ambiguity_reason: string
  evidence_quote: string
  resolution_status: string
  status: 'Unclear'
}

export interface MissingInfoItem {
  id: string
  topic: string
  why_needed: string
  status: 'Missing' | 'To Be Confirmed'
  current_value: string
}

export interface EvidenceQuote {
  id: string
  quote: string
  linked_to: string
  classification: 'Confirmed' | 'Unclear'
}

export interface ClarificationQuestion {
  id: string
  priority: 'High' | 'Medium' | 'Low'
  question: string
  reason: string
  target_topic: string
  answered: boolean
  client_answer: string
}

export interface DeliverableItem {
  id: string
  title: string
  description: string
  completed: boolean
  status_note: string
}

export interface EditableProjectBrief {
  project_summary: string
  client_goals: string[]
  target_users: string
  confirmed_scope: string[]
  out_of_scope_or_unconfirmed: string[]
  timeline_estimate: string
  budget_estimate: string
  technical_constraints: string[]
  assumptions_and_risks: string[]
  next_steps: string[]
}

export interface BriefRecord {
  id: number
  user_id: number
  title: string
  client_name: string
  original_request: string
  status: BriefStatus
  analysis_mode: AnalysisMode
  mode_label: string
  provider_name: string
  confirmed_requirements: ConfirmedRequirement[]
  unclear_requirements: UnclearRequirement[]
  missing_information: MissingInfoItem[]
  evidence_quotes: EvidenceQuote[]
  clarification_questions: ClarificationQuestion[]
  deliverables_checklist: DeliverableItem[]
  project_brief: EditableProjectBrief
  created_at: string
  updated_at: string
}

export interface BriefSummary {
  id: number
  title: string
  client_name: string
  status: BriefStatus
  analysis_mode: AnalysisMode
  mode_label: string
  confirmed_count: number
  unclear_count: number
  missing_count: number
  questions_count: number
  deliverables_count: number
  created_at: string
  updated_at: string
}

export interface UpdateBriefPayload {
  title?: string
  client_name?: string
  status?: BriefStatus
  confirmed_requirements?: ConfirmedRequirement[]
  unclear_requirements?: UnclearRequirement[]
  missing_information?: MissingInfoItem[]
  evidence_quotes?: EvidenceQuote[]
  clarification_questions?: ClarificationQuestion[]
  deliverables_checklist?: DeliverableItem[]
  project_brief?: EditableProjectBrief
}
