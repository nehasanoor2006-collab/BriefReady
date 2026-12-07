import type { BriefRecord } from '../types'

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatConfirmedText(brief: BriefRecord): string {
  if (brief.confirmed_requirements.length === 0) {
    return 'Confirmed Requirements:\n- None confirmed yet.'
  }
  const lines = brief.confirmed_requirements.map(
    (item, i) =>
      `${i + 1}. ${item.title} [${item.category}]\n   Detail: ${item.description}\n   Evidence: "${item.evidence_quote}"`,
  )
  return `Confirmed Requirements (${brief.title}):\n${lines.join('\n')}`
}

export function formatUnclearText(brief: BriefRecord): string {
  if (brief.unclear_requirements.length === 0) {
    return 'Unclear Requirements:\n- None.'
  }
  const lines = brief.unclear_requirements.map(
    (item, i) =>
      `${i + 1}. ${item.title} [${item.resolution_status}]\n   Why unclear: ${item.ambiguity_reason}\n   Evidence: "${item.evidence_quote}"`,
  )
  return `Unclear Requirements (${brief.title}):\n${lines.join('\n')}`
}

export function formatMissingText(brief: BriefRecord): string {
  if (brief.missing_information.length === 0) {
    return 'Missing Information:\n- None.'
  }
  const lines = brief.missing_information.map(
    (item, i) =>
      `${i + 1}. ${item.topic} [${item.current_value || item.status}]\n   Why needed: ${item.why_needed}`,
  )
  return `Missing Information (${brief.title}):\n${lines.join('\n')}`
}

export function formatQuestionsText(brief: BriefRecord): string {
  if (brief.clarification_questions.length === 0) {
    return 'Clarification Questions:\n- None.'
  }
  const lines = brief.clarification_questions.map(
    (q, i) =>
      `${i + 1}. [${q.priority} Priority | ${q.target_topic}] ${q.question}\n   Context: ${q.reason}\n   Answer: ${q.client_answer || 'To Be Confirmed'}`,
  )
  return `Clarification Questions for ${brief.client_name} (${brief.title}):\n${lines.join('\n')}`
}

export function formatDeliverablesText(brief: BriefRecord): string {
  if (brief.deliverables_checklist.length === 0) {
    return 'Deliverables Checklist:\n- None.'
  }
  const lines = brief.deliverables_checklist.map(
    (d) =>
      `- [${d.completed ? 'x' : ' '}] ${d.title} (${d.status_note}) — ${d.description}`,
  )
  return `Deliverables Checklist (${brief.title}):\n${lines.join('\n')}`
}

export function formatProjectBriefMarkdown(brief: BriefRecord): string {
  const pb = brief.project_brief
  const listOrTbc = (items: string[]) =>
    items.length > 0 ? items.map((x) => `- ${x}`).join('\n') : '- To Be Confirmed'

  return [
    `# Project Brief: ${brief.title}`,
    `**Client:** ${brief.client_name}`,
    `**Status:** ${brief.status}`,
    `**Analysis Mode:** ${brief.mode_label}`,
    '',
    `## 1. Project Summary`,
    pb.project_summary || 'To Be Confirmed',
    '',
    `## 2. Client Goals`,
    listOrTbc(pb.client_goals),
    '',
    `## 3. Target Users`,
    pb.target_users || 'To Be Confirmed',
    '',
    `## 4. Confirmed Scope`,
    listOrTbc(pb.confirmed_scope),
    '',
    `## 5. Unconfirmed / Open Items (To Be Confirmed)`,
    listOrTbc(pb.out_of_scope_or_unconfirmed),
    '',
    `## 6. Timeline & Budget`,
    `- **Timeline:** ${pb.timeline_estimate || 'To Be Confirmed'}`,
    `- **Budget:** ${pb.budget_estimate || 'To Be Confirmed'}`,
    '',
    `## 7. Technical Constraints`,
    listOrTbc(pb.technical_constraints),
    '',
    `## 8. Deliverables Checklist`,
    brief.deliverables_checklist.length > 0
      ? brief.deliverables_checklist
          .map(
            (d) =>
              `- [${d.completed ? 'x' : ' '}] **${d.title}** (${d.status_note}): ${d.description}`,
          )
          .join('\n')
      : '- To Be Confirmed',
    '',
    `## 9. Prioritized Client Clarification Questions`,
    brief.clarification_questions.length > 0
      ? brief.clarification_questions
          .map(
            (q, idx) =>
              `${idx + 1}. **[${q.priority}]** ${q.question} *(Answer: ${q.client_answer || 'To Be Confirmed'})*`,
          )
          .join('\n')
      : '- None',
    '',
    `## 10. Original Client Request (Preserved Verbatim)`,
    `> ${brief.original_request.replace(/\n/g, '\n> ')}`,
  ].join('\n')
}
