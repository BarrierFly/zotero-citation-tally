/**
 * Pure data shapes and formatting for citation lookup failures.
 *
 * This module deliberately has no imports: the Node unit tests load it
 * directly, while the Zotero-facing helpers live in failureReport.ts.
 */

export type FailureStatus = 'not_found' | 'api_error' | 'no_identifier' | 'rate_limited' | 'backoff' | 'item_error'

export interface FailureDetail {
  itemID: number
  itemTitle: string
  /** Database id, or `item`/`settings` for failures outside a source lookup. */
  source: string
  status: FailureStatus
  /** Human-readable reason, including HTTP status/network error where known. */
  reason: string
}

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Shorten a value without cutting off the end of an identifier or URL. */
export function truncateText(value: string, max: number): string {
  const text = String(value ?? '')
  if (max <= 1 || text.length <= max) return text
  return `${text.slice(0, max - 1)}…`
}

export interface GroupedFailure {
  failure: FailureDetail
  count: number
}

/**
 * Automatic updates retry transient failures, so the same item/source/reason
 * can occur several times in one run. Collapse exact duplicates while keeping
 * the first-seen order; different reasons stay separate rows.
 */
export function groupFailures(failures: readonly FailureDetail[]): GroupedFailure[] {
  const groups: GroupedFailure[] = []
  const indexes = new Map<string, number>()

  for (const failure of failures) {
    const key = JSON.stringify([failure.itemID, failure.source, failure.status, failure.reason])
    const existing = indexes.get(key)
    if (existing !== undefined) {
      groups[existing].count++
      continue
    }
    indexes.set(key, groups.length)
    groups.push({ failure, count: 1 })
  }

  return groups
}

export function failureItemLabel(failure: FailureDetail): string {
  return truncateText(failure.itemTitle || `Item ${failure.itemID}`, 70)
}

/** One-line form used in the live progress window and in the debug log. */
export function formatFailureLine(failure: FailureDetail, sourceName: string = failure.source): string {
  return `${failureItemLabel(failure)} — ${sourceName}: ${failure.reason}`
}

export interface FailureReportStrings {
  title: string
  summary: string
  hint: string
  item: string
  source: string
  status: string
  reason: string
  statuses: Record<FailureStatus, string>
}

function cell(text: string, extraStyle = ''): string {
  return `<td style="padding:5px 8px;vertical-align:top;border-bottom:1px solid #d7d7d7;${extraStyle}">${text}</td>`
}

/**
 * Render every failure as one row. Reasons are escaped before being inserted,
 * because item titles and API error strings are untrusted input.
 */
export function buildFailureReportHtml(
  failures: readonly FailureDetail[],
  strings: FailureReportStrings,
  sourceName: (source: string) => string,
): string {
  const rows = groupFailures(failures)
    .map(({ failure, count }) => {
      const reason = escapeHtml(failure.reason).replace(/\n/g, '<br>')
      const source = escapeHtml(sourceName(failure.source))
      const status = escapeHtml(strings.statuses[failure.status] || failure.status)
      const reasonCell = count > 1 ? `${reason} <span style="color:#777">×${count}</span>` : reason
      return `<tr>${cell(escapeHtml(failureItemLabel(failure)), 'white-space:nowrap')}${cell(
        source,
      )}${cell(status, 'white-space:nowrap')}${cell(reasonCell)}</tr>`
    })
    .join('')

  return [
    '<div style="font:13px -moz-system-font,sans-serif;color:inherit">',
    `<h2 style="margin:0 0 6px;font-size:16px">${escapeHtml(strings.title)}</h2>`,
    `<p style="margin:0 0 4px">${escapeHtml(strings.summary)}</p>`,
    `<p style="margin:0 0 12px;color:#777">${escapeHtml(strings.hint)}</p>`,
    '<table style="width:100%;border-collapse:collapse;text-align:left">',
    '<thead><tr>',
    `<th style="padding:5px 8px;border-bottom:2px solid #999">${escapeHtml(strings.item)}</th>`,
    `<th style="padding:5px 8px;border-bottom:2px solid #999">${escapeHtml(strings.source)}</th>`,
    `<th style="padding:5px 8px;border-bottom:2px solid #999">${escapeHtml(strings.status)}</th>`,
    `<th style="padding:5px 8px;border-bottom:2px solid #999">${escapeHtml(strings.reason)}</th>`,
    '</tr></thead><tbody>',
    rows,
    '</tbody></table></div>',
  ].join('')
}
