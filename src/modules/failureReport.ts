/**
 * Zotero-facing part of the failure report: localized names and the dialog
 * shown after a citation run. Formatting itself lives in failureReportData.ts
 * so it can be tested with plain Node.
 */

import { getString } from '../utils/locale'

import { buildFailureReportHtml } from './failureReportData'

import type { FluentMessageId } from '../../typings/i10n'
import type { FailureDetail, FailureReportStrings, FailureStatus } from './failureReportData'

export {
  buildFailureReportHtml,
  escapeHtml,
  failureItemLabel,
  formatFailureLine,
  groupFailures,
  truncateText,
} from './failureReportData'
export type { FailureDetail, FailureReportStrings, FailureStatus, GroupedFailure } from './failureReportData'

const SOURCE_KEYS: Record<string, FluentMessageId> = {
  crossref: 'database-crossref',
  inspire: 'database-inspire',
  semanticscholar: 'database-semanticscholar',
  openalex: 'database-openalex',
  avgcite: 'database-avgcite',
}

const STATUS_KEYS: Record<FailureStatus, FluentMessageId> = {
  not_found: 'failure-report-status-not-found',
  api_error: 'failure-report-status-api-error',
  no_identifier: 'failure-report-status-no-identifier',
  rate_limited: 'failure-report-status-rate-limited',
  backoff: 'failure-report-status-backoff',
  item_error: 'failure-report-status-item-error',
}

export function getFailureSourceName(source: string): string {
  const key = SOURCE_KEYS[source.toLowerCase()]
  return key ? getString(key) : source
}

export function getFailureReportStrings(count: number, scope: 'lookup' | 'avgcite' = 'lookup'): FailureReportStrings {
  const statuses = {} as Record<FailureStatus, string>
  for (const status of Object.keys(STATUS_KEYS) as FailureStatus[]) {
    statuses[status] = getString(STATUS_KEYS[status])
  }
  if (scope === 'avgcite') {
    return {
      title: getString('avgcite-report-title'),
      summary: getString('avgcite-report-summary', { args: { count } }),
      hint: getString('avgcite-report-hint'),
      item: getString('failure-report-column-item'),
      source: getString('failure-report-column-source'),
      status: getString('failure-report-column-status'),
      reason: getString('failure-report-column-reason'),
      statuses,
    }
  }
  return {
    title: getString('failure-report-title'),
    summary: getString('failure-report-summary', { args: { count } }),
    hint: getString('failure-report-hint'),
    item: getString('failure-report-column-item'),
    source: getString('failure-report-column-source'),
    status: getString('failure-report-column-status'),
    reason: getString('failure-report-column-reason'),
    statuses,
  }
}

/**
 * A single open report dialog, reused across runs.
 *
 * Each failing run used to open its own `ztoolkit.Dialog`. A bulk import (one
 * add notification per item) then stacked one dialog per item on screen, and a
 * manual run could leave two dialogs behind. There is now at most one report
 * window at a time: a newer report replaces the content of the open one.
 */
let openReportDialog: { dialog: any; scope: 'lookup' | 'avgcite' } | null = null

/**
 * Open a scrollable report listing every skipped/failed item of a run.
 * Never throws: a reporting failure must not abort an already-finished update.
 */
export function showFailureReport(failures: readonly FailureDetail[], scope: 'lookup' | 'avgcite' = 'lookup'): void {
  if (failures.length === 0 || !addon.data.alive) return

  try {
    const html = buildFailureReportHtml(failures, getFailureReportStrings(failures.length, scope), getFailureSourceName)

    // Replace the content of the report that is already on screen instead of
    // stacking another dialog on top of it.
    const existing = openReportDialog
    if (existing) {
      try {
        const doc = existing.dialog.window?.document
        const container = doc?.getElementById('citationtally-failure-report')
        if (container) {
          container.innerHTML = html
          const title = getString(scope === 'avgcite' ? 'avgcite-report-window-title' : 'failure-report-window-title')
          if (doc) doc.title = title
          existing.scope = scope
          existing.dialog.window.focus()
          return
        }
      } catch (e) {
        ztoolkit.log('Failed to refresh the open failure report:', e)
      }
      // The window is gone (closed by the user while we were writing to it).
      openReportDialog = null
    }

    const dialog = new ztoolkit.Dialog(1, 1)
    dialog.addCell(0, 0, {
      tag: 'div',
      namespace: 'html',
      id: 'citationtally-failure-report',
      styles: {
        width: '800px',
        maxHeight: '560px',
        overflow: 'auto',
      },
      properties: {
        innerHTML: html,
      },
    })
    dialog.setDialogData({
      unloadCallback: () => {
        addon.data.failureDialogs?.delete(dialog)
        if (openReportDialog?.dialog === dialog) openReportDialog = null
      },
    })
    dialog.open(getString(scope === 'avgcite' ? 'avgcite-report-window-title' : 'failure-report-window-title'), {
      width: 860,
      height: 660,
      resizable: true,
      centerscreen: true,
      fitContent: false,
    })
    addon.data.failureDialogs?.add(dialog)
    openReportDialog = { dialog, scope }
  } catch (e) {
    ztoolkit.log('Failed to show citation failure report:', e)
  }
}
