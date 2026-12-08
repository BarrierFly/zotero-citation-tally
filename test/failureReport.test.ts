import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildFailureReportHtml,
  escapeHtml,
  formatFailureLine,
  groupFailures,
  truncateText,
} from '../src/modules/failureReportData.ts'

import type { FailureDetail, FailureReportStrings } from '../src/modules/failureReportData.ts'

const strings: FailureReportStrings = {
  title: 'Failures',
  summary: '3 failed lookups',
  hint: 'Reasons below',
  item: 'Item',
  source: 'Source',
  status: 'Result',
  reason: 'Reason',
  statuses: {
    not_found: 'Not found',
    api_error: 'API error',
    no_identifier: 'No identifier',
    rate_limited: 'Rate limited',
    backoff: 'Backoff',
    item_error: 'Item error',
  },
}

function failure(overrides: Partial<FailureDetail> = {}): FailureDetail {
  return {
    itemID: 1,
    itemTitle: 'A paper',
    source: 'crossref',
    status: 'api_error',
    reason: 'HTTP 503',
    ...overrides,
  }
}

test('escapeHtml escapes every character used in HTML attributes and text', () => {
  assert.equal(escapeHtml(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;')
})

test('truncateText keeps short values and shortens long ones', () => {
  assert.equal(truncateText('12345', 10), '12345')
  assert.equal(truncateText('12345', 5), '12345')
  assert.equal(truncateText('123456', 5), '1234…')
})

test('groupFailures collapses identical retries but keeps distinct reasons', () => {
  const groups = groupFailures([
    failure({ reason: 'HTTP 503' }),
    failure({ reason: 'HTTP 503' }),
    failure({ reason: 'HTTP 503', source: 'openalex' }),
    failure({ reason: 'HTTP 500' }),
  ])

  assert.deepEqual(
    groups.map(({ failure: entry, count }) => [entry.source, entry.reason, count]),
    [
      ['crossref', 'HTTP 503', 2],
      ['openalex', 'HTTP 503', 1],
      ['crossref', 'HTTP 500', 1],
    ],
  )
})

test('formatFailureLine names the item, source, and reason', () => {
  assert.equal(
    formatFailureLine(failure({ itemTitle: 'Paper', reason: 'HTTP 404' }), 'Crossref'),
    'Paper — Crossref: HTTP 404',
  )
  assert.equal(formatFailureLine(failure({ itemTitle: '', itemID: 42 })), 'Item 42 — crossref: HTTP 503')
  assert.ok(formatFailureLine(failure({ itemTitle: 'x'.repeat(100) })).includes('…'))
})

test('failure report HTML escapes untrusted text and shows repeated failures', () => {
  const html = buildFailureReportHtml(
    [
      failure({ itemTitle: '<img src=x>', reason: 'DOI 10.1/<bad> & "quoted"' }),
      failure({ itemTitle: '<img src=x>', reason: 'DOI 10.1/<bad> & "quoted"' }),
      failure({ source: 'inspire', status: 'not_found', reason: 'HTTP 404' }),
    ],
    strings,
    (source) => source,
  )

  assert.ok(html.includes('&lt;img src=x&gt;'), 'item title must be escaped')
  assert.ok(!html.includes('<img'), 'item title must not become markup')
  assert.ok(html.includes('&lt;bad&gt; &amp; &quot;quoted&quot;'), 'reason must be escaped exactly once')
  assert.ok(html.includes('×2'), 'identical failures must show a retry count')
  assert.ok(html.includes('Not found'))
  for (const header of ['Item', 'Source', 'Result', 'Reason']) {
    assert.ok(html.includes(header))
  }
})
