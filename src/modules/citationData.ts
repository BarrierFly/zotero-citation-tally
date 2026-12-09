/**
 * Pure helpers for the data that lives in Zotero items and their Extra field.
 *
 * Keeping this module free of Zotero runtime access makes the parsing rules
 * testable with plain Node and, more importantly, gives every caller the same
 * notion of what an identifier, a date, or a database name is.
 */

export const DATABASE_IDS = ['crossref', 'inspire', 'semanticscholar', 'openalex'] as const
export type DatabaseId = (typeof DATABASE_IDS)[number]

/**
 * Names written into Extra. These are deliberately stable English names: Extra
 * is synchronized between machines with different Zotero UI languages, so the
 * storage format must not depend on the current locale. Old releases used the
 * localized display names, which happened to be identical for these four
 * databases; the aliases below keep those records readable.
 */
export const DATABASE_STORAGE_NAMES: Record<DatabaseId, string> = {
  crossref: 'Crossref',
  inspire: 'INSPIRE',
  semanticscholar: 'SemanticScholar',
  openalex: 'OpenAlex',
}

const DATABASE_ALIASES: Record<string, DatabaseId> = {
  crossref: 'crossref',
  inspire: 'inspire',
  inspirehep: 'inspire',
  semanticscholar: 'semanticscholar',
  semanticsscholar: 'semanticscholar',
  openalex: 'openalex',
}

export function isDatabaseId(value: string): value is DatabaseId {
  return (DATABASE_IDS as readonly string[]).includes(value)
}

/**
 * Normalize a database label found inside an Extra entry. Handles the old
 * zotero-cc names (`INSPIRE-HEP`, `Semantic Scholar`) and old formats that
 * appended the identifier type (`INSPIRE-HEP/arXiv`).
 */
export function normalizeDatabaseName(raw: string): DatabaseId | null {
  const cleaned = raw
    .split('/')[0]
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '')
  return DATABASE_ALIASES[cleaned] || null
}

export type IdentifierType = 'doi' | 'arxiv'

export interface ItemIdentifier {
  type: IdentifierType
  id: string
  source: string
}

export interface IdentifierFields {
  doi?: string
  archiveID?: string
  reportNumber?: string
  extra?: string
  url?: string
  callNumber?: string
}

/** Fields examined by {@link extractIdentifiers}, in the order they are read. */
export const IDENTIFIER_FIELDS = ['DOI', 'archiveID', 'reportNumber', 'Extra', 'URL', 'callNumber'] as const

/** Short label for an identifier in a failure reason. */
export function describeIdentifier(identifier: ItemIdentifier): string {
  return `${identifier.type === 'doi' ? 'DOI' : 'arXiv'} ${identifier.id}`
}

/**
 * Explain why a source could not be queried, naming the fields that were
 * checked and the identifiers that were found but are not usable there.
 */
export function describeMissingIdentifiers(database: string, identifiers: readonly ItemIdentifier[]): string {
  if (identifiers.length === 0) {
    return `${database}: no DOI or arXiv ID found in ${IDENTIFIER_FIELDS.join(', ')}`
  }
  return `${database}: no usable DOI found (${identifiers.map(describeIdentifier).join('; ')})`
}

const NEW_ARXIV_ID = /^\d{4}\.\d{4,5}(?:v\d+)?$/
const OLD_ARXIV_ID = /^[a-z-]+(?:\.[a-z]{2})?\/\d{7}(?:v\d+)?$/i
const DOI_PATTERN = /^10\.\d{4,9}\/\S+$/i

/**
 * `decodeURIComponent` throws on malformed percent escapes. A single bad DOI
 * must not abort a whole update run, so decode failures return the input as-is.
 */
export function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * Turn a DOI (plain, URL, `doi:`-prefixed, or percent-encoded) into the bare
 * form used by every API. Returns null when the value cannot be a DOI.
 */
export function normalizeDoi(raw: string | undefined | null): string | null {
  if (!raw) return null
  let doi = safeDecodeURIComponent(String(raw)).trim()
  doi = doi
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .replace(/^\/+/, '')
    .trim()
  if (!DOI_PATTERN.test(doi)) return null
  return doi
}

/**
 * Accepts new-style (`2201.02177`) and old-style (`hep-th/9901001`) arXiv IDs,
 * with an optional `arXiv:` prefix, an optional version suffix, and arXiv URLs.
 */
export function normalizeArxivId(raw: string | undefined | null): string | null {
  if (!raw) return null
  let value = String(raw).trim()
  if (!value) return null

  const urlMatch = /arxiv\.org\/(?:abs|pdf)\/([^?#\s]+)/i.exec(value)
  if (urlMatch) {
    value = safeDecodeURIComponent(urlMatch[1]).replace(/\.pdf$/i, '')
  } else {
    value = value.replace(/^arxiv:\s*/i, '').trim()
  }

  // A field can contain `arXiv:2201.02177 [hep-th]` or similar annotations.
  const token = value.split(/[\s,;]+/)[0]?.replace(/\.pdf$/i, '')
  if (!token || !(NEW_ARXIV_ID.test(token) || OLD_ARXIV_ID.test(token))) {
    return null
  }
  // INSPIRE and Semantic Scholar both resolve without the version suffix.
  return token.replace(/v\d+$/i, '')
}

function matchArxivField(value: string | undefined): string | null {
  if (!value) return null
  for (const line of value.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    // `reportNumber` can contain several identifiers; only lines that are an
    // arXiv ID or explicitly start with `arXiv:` are trusted.
    if (!/^arxiv\s*:/i.test(trimmed)) continue
    const id = normalizeArxivId(trimmed)
    if (id) return id
  }
  // `archiveID` and `callNumber` commonly contain the bare ID.
  return normalizeArxivId(value)
}

function arxivFromArxivDoi(doi: string): string | null {
  const match = /^10\.48550\/arxiv\.(.+)$/i.exec(doi)
  return match ? normalizeArxivId(match[1]) : null
}

/**
 * Extract all usable identifiers from an item. DOI is preferred, followed by
 * arXiv IDs from the usual Zotero fields. Duplicates are removed.
 */
export function extractIdentifiers(fields: IdentifierFields): ItemIdentifier[] {
  const identifiers: ItemIdentifier[] = []
  const add = (type: IdentifierType, id: string, source: string) => {
    if (!id) return
    if (identifiers.some((existing) => existing.type === type && existing.id.toLowerCase() === id.toLowerCase())) {
      return
    }
    identifiers.push({ type, id, source })
  }

  const doi = normalizeDoi(fields.doi)
  if (doi) {
    add('doi', doi, 'DOI')
    const arxivFromDoi = arxivFromArxivDoi(doi)
    if (arxivFromDoi) add('arxiv', arxivFromDoi, 'DOI')
  }

  const archiveID = matchArxivField(fields.archiveID)
  if (archiveID) add('arxiv', archiveID, 'archiveID')

  const reportNumber = matchArxivField(fields.reportNumber)
  if (reportNumber) add('arxiv', reportNumber, 'reportNumber')

  if (fields.extra) {
    for (const line of fields.extra.split('\n')) {
      const match = /^arxiv\s*:\s*(.+)$/i.exec(line.trim())
      if (!match) continue
      const id = normalizeArxivId(match[1])
      if (id) add('arxiv', id, 'extra')
    }
  }

  const urlArxiv = normalizeArxivId(fields.url)
  if (urlArxiv && /arxiv\.org\//i.test(fields.url || '')) add('arxiv', urlArxiv, 'url')

  const callNumber = matchArxivField(fields.callNumber)
  if (callNumber) add('arxiv', callNumber, 'callNumber')

  return identifiers
}

export interface ExtraEntry<T> {
  value: T
  date: string | null
  dateMs: number
}

export interface ParsedExtra {
  citations: Partial<Record<DatabaseId, ExtraEntry<number>>>
  fwci: Partial<Record<DatabaseId, ExtraEntry<number>>>
  avgCite: Partial<Record<DatabaseId, ExtraEntry<number>>>
}

export interface ParsedExtraLine {
  kind: 'citations' | 'fwci' | 'avgCite'
  database: DatabaseId
}

function parseEntryDate(raw: string | undefined): { date: string | null; dateMs: number } {
  if (!raw) return { date: null, dateMs: 0 }
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw.trim())
  if (!match) return { date: null, dateMs: 0 }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const time = Date.UTC(year, month - 1, day)
  const check = new Date(time)
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return { date: null, dateMs: 0 }
  }
  const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return { date, dateMs: time }
}

function pickNewest<T>(
  current: ExtraEntry<T> | undefined,
  value: T,
  date: string | null,
  dateMs: number,
): ExtraEntry<T> {
  if (!current) return { value, date, dateMs }
  // A dated entry always supersedes an undated one. Entries with the same date
  // keep the first occurrence, which is the newest because writes prepend.
  if (dateMs > current.dateMs) return { value, date, dateMs }
  return current
}

export function parsePluginLine(line: string): ParsedExtraLine | null {
  const trimmed = line.trim()

  let match = /^Citations:\s*\d+\s*\(([^)]+)\)/i.exec(trimmed)
  if (match) {
    const database = normalizeDatabaseName(match[1])
    return database ? { kind: 'citations', database } : null
  }
  // Legacy `Citation Count: N (db)` lines are handled like `Citations: N (db)`
  // so the history cap applies to them as well.
  match = /^Citation\s*Count:\s*\d+\s*\(([^)]+)\)/i.exec(trimmed)
  if (match) {
    const database = normalizeDatabaseName(match[1])
    return database ? { kind: 'citations', database } : null
  }
  match = /^\d+\s+citations\s*\(([^)]+)\)/i.exec(trimmed)
  if (match) {
    const database = normalizeDatabaseName(match[1])
    return database ? { kind: 'citations', database } : null
  }
  match = /^Citations\s*\(([^)]+)\):/i.exec(trimmed)
  if (match) {
    const database = normalizeDatabaseName(match[1])
    return database ? { kind: 'citations', database } : null
  }

  match = /^FWCI:\s*-?\d+(?:\.\d+)?\s*\(([^)]+)\)/i.exec(trimmed)
  if (match) {
    const database = normalizeDatabaseName(match[1])
    return database ? { kind: 'fwci', database } : null
  }

  match = /^AvgCite:\s*-?\d+(?:\.\d+)?\s*\(([^)]+)\)/i.exec(trimmed)
  if (match) {
    const database = normalizeDatabaseName(match[1])
    return database ? { kind: 'avgCite', database } : null
  }

  return null
}

function parseCitationsLine(line: string): { database: DatabaseId; count: number; date: string | null } | null {
  const trimmed = line.trim()
  let match = /^Citations:\s*(\d+)\s*\(([^)]+)\)(?:\s*\[([^\]]+)\])?/i.exec(trimmed)
  let database: DatabaseId | null = null
  let count: number | null = null
  let dateRaw: string | undefined

  if (!match) {
    // Older releases and sibling plugins wrote `Citation Count: N (db) [date]`.
    // Those lines were valid citation records, so keep reading libraries that
    // still contain them instead of dropping the whole item.
    match = /^Citation\s*Count:\s*(\d+)\s*\(([^)]+)\)(?:\s*\[([^\]]+)\])?/i.exec(trimmed)
  }

  if (match) {
    database = normalizeDatabaseName(match[2])
    count = Number(match[1])
    dateRaw = match[3]
  } else {
    match = /^(\d+)\s+citations\s*\(([^)]+)\)(?:\s*\[([^\]]+)\])?/i.exec(trimmed)
    if (match) {
      count = Number(match[1])
      database = normalizeDatabaseName(match[2])
      dateRaw = match[3]
    } else {
      match = /^Citations\s*\(([^)]+)\):\s*(\d+)/i.exec(trimmed)
      if (match) {
        database = normalizeDatabaseName(match[1])
        count = Number(match[2])
      }
    }
  }

  if (!database || count === null || !Number.isFinite(count) || count < 0) return null
  return { database, count, date: parseEntryDate(dateRaw).date }
}

function parseFwciLine(line: string): { database: DatabaseId; value: number; date: string | null } | null {
  const match = /^FWCI:\s*(-?\d+(?:\.\d+)?)\s*\(([^)]+)\)(?:\s*\[([^\]]+)\])?/i.exec(line.trim())
  if (!match) return null
  const database = normalizeDatabaseName(match[2])
  const value = Number(match[1])
  if (!database || !Number.isFinite(value)) return null
  return { database, value, date: parseEntryDate(match[3]).date }
}

function parseAvgCiteLine(line: string): { database: DatabaseId; value: number; date: string | null } | null {
  const match = /^AvgCite:\s*(-?\d+(?:\.\d+)?)\s*\(([^)]+)\)(?:\s*\[([^\]]+)\])?/i.exec(line.trim())
  if (!match) return null
  const database = normalizeDatabaseName(match[2])
  const value = Number(match[1])
  if (!database || !Number.isFinite(value)) return null
  return { database, value, date: parseEntryDate(match[3]).date }
}

/**
 * Parse the three plugin-owned entry types in one pass. Unknown lines and
 * malformed values are ignored rather than producing `NaN` in the UI.
 */
export function parseExtra(extra: string | undefined | null): ParsedExtra {
  const parsed: ParsedExtra = { citations: {}, fwci: {}, avgCite: {} }
  if (!extra) return parsed

  for (const line of extra.split('\n')) {
    const citation = parseCitationsLine(line)
    if (citation) {
      const { date, dateMs } = parseEntryDate(citation.date || undefined)
      parsed.citations[citation.database] = pickNewest(
        parsed.citations[citation.database],
        citation.count,
        date,
        dateMs,
      )
      continue
    }

    const fwci = parseFwciLine(line)
    if (fwci) {
      const { date, dateMs } = parseEntryDate(fwci.date || undefined)
      parsed.fwci[fwci.database] = pickNewest(parsed.fwci[fwci.database], fwci.value, date, dateMs)
      continue
    }

    const avgCite = parseAvgCiteLine(line)
    if (avgCite) {
      const { date, dateMs } = parseEntryDate(avgCite.date || undefined)
      parsed.avgCite[avgCite.database] = pickNewest(parsed.avgCite[avgCite.database], avgCite.value, date, dateMs)
    }
  }

  return parsed
}

/**
 * Pick the entry with the newest date across all databases.
 */
export function pickLatestEntry<T>(
  entries: Partial<Record<DatabaseId, ExtraEntry<T>>>,
  order: readonly DatabaseId[] = DATABASE_IDS,
): (ExtraEntry<T> & { database: DatabaseId }) | null {
  let best: (ExtraEntry<T> & { database: DatabaseId }) | null = null
  for (const database of order) {
    const entry = entries[database]
    if (!entry) continue
    if (!best || entry.dateMs > best.dateMs) {
      best = { ...entry, database }
    }
  }
  return best
}

export const MAX_HISTORY_PER_SOURCE = 20

/**
 * Keep the newest `MAX_HISTORY_PER_SOURCE` plugin-written lines for each
 * entry kind and database. Non-plugin lines are never touched. Writes prepend,
 * so scanning from the top keeps the newest entries.
 */
export function trimExtraHistory(extra: string, maxPerSource = MAX_HISTORY_PER_SOURCE): string {
  const kept: string[] = []
  const counts = new Map<string, number>()

  for (const line of extra.split('\n')) {
    const parsed = parsePluginLine(line)
    if (!parsed) {
      kept.push(line)
      continue
    }
    const key = `${parsed.kind}:${parsed.database}`
    const count = counts.get(key) || 0
    if (count >= maxPerSource) continue
    counts.set(key, count + 1)
    kept.push(line)
  }

  return kept.join('\n')
}

export function formatDate(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Parsed publication date. `month === 0` means only the year is known. */
export interface PublicationDate {
  year: number
  month: number
  day: number | null
}

const MIN_YEAR = 1000
const MAX_YEAR = 2100

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
}

function isYearToken(token: string): boolean {
  return /^\d{4}$/.test(token) && Number(token) >= MIN_YEAR && Number(token) <= MAX_YEAR
}

/** Month number for a numeric or English month token, or null. */
function monthFromToken(token: string): number | null {
  if (/^\d{1,2}$/.test(token)) {
    const value = Number(token)
    return value >= 1 && value <= 12 ? value : null
  }
  return MONTH_NAMES[token.toLowerCase()] ?? null
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function isRealDate(year: number, month: number, day: number): boolean {
  return day >= 1 && day <= daysInMonth(year, month)
}

/**
 * Split a free-form date into runs of digits and runs of letters. CJK date
 * markers (年/月/日/号) are treated as separators so `2020年5月15日` tokenizes
 * like `2020-05-15`.
 */
export function tokenizeDate(value: string): string[] {
  return (value.replace(/[年月日号]/g, ' ').match(/\p{L}+|\p{N}+/gu) || []).map((token) => token.trim())
}

/**
 * Best reading of a three-token window as a calendar date, or null.
 *
 * The year is whichever token is a four-digit year. Of the remaining two the
 * month is the month name, else the only value that can be a month (> 12 is a
 * day). When both could be a month, the token that follows a leading year is
 * the month (Y-M-D); a trailing year is read as D-M-Y. Both orders are checked
 * against the calendar so `15.05.2020` and `2020.05.15` both resolve.
 */
function dateFromWindow(tokens: string[], start: number): PublicationDate | null {
  const window = tokens.slice(start, start + 3)
  const yearIndex = window.findIndex(isYearToken)
  if (yearIndex === -1) return null
  const year = Number(window[yearIndex])
  const rest = window.map((token, index) => ({ token, index })).filter((entry) => entry.index !== yearIndex)

  const named = rest.filter((entry) => monthFromToken(entry.token) !== null && !/^\d{1,2}$/.test(entry.token))
  const numeric = rest.filter((entry) => /^\d{1,2}$/.test(entry.token))

  let month: number | null = null
  let day: number | null = null

  if (named.length === 1) {
    month = monthFromToken(named[0].token)
    day = numeric.length === 1 ? Number(numeric[0].token) : null
  } else if (numeric.length === 2) {
    const [first, second] = numeric.map((entry) => Number(entry.token))
    // Within the window, "closer to the year" token is the month when the year
    // leads (Y-M-D); otherwise the remaining order is day-month-year.
    const monthFirst = yearIndex === 0 ? first : second
    const dayValue = yearIndex === 0 ? second : first
    if (monthFromToken(String(monthFirst)) !== null) {
      month = monthFirst
      day = dayValue
    }
  }

  if (month === null || day === null) return null
  if (month < 1 || month > 12 || !isRealDate(year, month, day)) return null
  return { year, month, day }
}

/** Best reading of a two-token window as year + month, or null. */
function yearMonthFromWindow(tokens: string[], start: number): PublicationDate | null {
  const window = tokens.slice(start, start + 2)
  const yearIndex = window.findIndex(isYearToken)
  if (yearIndex === -1) return null
  const year = Number(window[yearIndex])
  const other = window[1 - yearIndex]
  const month = monthFromToken(other)
  if (month === null) return null
  return { year, month, day: null }
}

/**
 * Parse a Zotero `date` field into the most precise publication date the text
 * supports.
 *
 * The fixed formats (`YYYY-MM-DD`, `YYYY-MM`, bare `YYYY`) are tried first to
 * keep existing behaviour. Free-form text then goes through a token cascade: a
 * three-token window as year-month-day, else a two-token window as year-month,
 * else a single token as year. The earliest window that yields a valid calendar
 * date wins, since a Zotero date field normally starts with the date.
 */
export function parsePublicationDate(value: string | null | undefined): PublicationDate | null {
  const dateStr = String(value ?? '').trim()
  if (!dateStr) return null

  // YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  const fullDateMatch = dateStr.match(/\b(1[0-9]{3}|20[0-9]{2}|2100)[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  if (fullDateMatch) {
    const year = parseInt(fullDateMatch[1], 10)
    const month = parseInt(fullDateMatch[2], 10)
    const day = parseInt(fullDateMatch[3], 10)
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day }
    }
  }

  // YYYY-MM, YYYY/MM
  const yearMonthMatch = dateStr.match(/\b(1[0-9]{3}|20[0-9]{2}|2100)[-/.](\d{1,2})\b/)
  if (yearMonthMatch) {
    const year = parseInt(yearMonthMatch[1], 10)
    const month = parseInt(yearMonthMatch[2], 10)
    if (month >= 1 && month <= 12) {
      return { year, month, day: null }
    }
  }

  const tokens = tokenizeDate(dateStr)
  for (let start = 0; start + 3 <= tokens.length; start++) {
    const parsed = dateFromWindow(tokens, start)
    if (parsed) return parsed
  }
  for (let start = 0; start + 2 <= tokens.length; start++) {
    const parsed = yearMonthFromWindow(tokens, start)
    if (parsed) return parsed
  }
  for (const token of tokens) {
    if (isYearToken(token)) return { year: Number(token), month: 0, day: null }
  }
  return null
}

/**
 * Width used to zero-pad numbers shown in custom columns. The item tree sorts
 * column data as strings, so the padding is what makes the sort numeric.
 */
export const SORT_PAD_WIDTH = 12

/**
 * Sort key for "no value".
 *
 * Zotero's locale collation places `-` before every digit (measured on 7.0.32
 * and 10.0.6), so the old `-` placeholder sorted *above* every real value in an
 * ascending sort. Zotero's built-in columns put rows without a value last, which
 * needs a key that compares after digits; `z` does in every locale we tested.
 */
export const SORT_EMPTY_KEY = 'z'.repeat(SORT_PAD_WIDTH)

/**
 * Encode a displayed numeric value so the item tree's lexicographic sort
 * matches the numeric order.
 *
 * Values are scaled to hundredths and zero-padded to a fixed width, so the
 * string length is constant and compares like a number. Padding the literal
 * text instead would break as soon as the integer parts differ in length
 * (`"2.50"` vs `"10.00"`), which is the normal case for FWCI and AvgCite.
 *
 * Negative values are complemented so that a larger magnitude gives a smaller
 * key (-12 before -2), and prefixed with '-', which sorts before every digit.
 */
export function sortableNumber(value: string): string {
  if (value === '-') return SORT_EMPTY_KEY
  if (!value || !value.trim()) return SORT_EMPTY_KEY
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return SORT_EMPTY_KEY

  const scaled = Math.round(Math.abs(numeric) * 100)
  const limit = 10 ** SORT_PAD_WIDTH
  // Very large values cannot be represented at this resolution; fall back to
  // the placeholder rather than emitting a key of the wrong width, which would
  // silently corrupt the sort order.
  if (!Number.isFinite(scaled) || scaled >= limit) return SORT_EMPTY_KEY

  // `scaled === 0` covers values that round to zero (e.g. -0.001). Using the
  // complement for those would produce `limit` itself, one digit wider than
  // every other key, which sorts after all positive values.
  const negative = numeric < 0 && scaled > 0
  const key = negative ? limit - scaled : scaled
  return `${negative ? '-' : ''}${String(key).padStart(SORT_PAD_WIDTH, '0')}`
}

/**
 * Inverse of {@link sortableNumber}. Returns null for the placeholder or any
 * value that was not produced by it, so callers can fall back to raw text.
 */
export function sortableNumberToNumber(encoded: string): number | null {
  if (!encoded || encoded === SORT_EMPTY_KEY) return null
  const negative = encoded.startsWith('-')
  const digits = negative ? encoded.slice(1) : encoded
  if (!/^\d+$/.test(digits) || digits.length !== SORT_PAD_WIDTH) return null

  const key = Number(digits)
  const limit = 10 ** SORT_PAD_WIDTH
  const scaled = negative ? limit - key : key
  if (!Number.isFinite(scaled)) return null
  // `sortableNumber` writes zero as a plain `0` key, never as a complement.
  if (negative && scaled === limit) return null
  const value = scaled / 100
  return negative ? -value : value
}

/**
 * Build a Semantic Scholar paper path for an arXiv ID.
 *
 * Old-style IDs (`hep-th/9901001`) must keep their literal slash: the
 * percent-encoded form `arXiv:hep-th%2F9901001` is answered with `429 Too Many
 * Requests` for every ID, valid or not, so encoding it silently made all
 * old-style arXiv papers unfetchable. New-style IDs contain no slash.
 */
export function semanticScholarArxivPath(arxivId: string): string {
  return `arXiv:${encodeURIComponent(arxivId).replace(/%2F/gi, '/')}`
}

/**
 * Map Zotero's `browser.theme.toolbar-theme` preference to a light/dark answer.
 *
 * Zotero's own Appearance pane binds this preference to a "Color Scheme" radio
 * group in `preferences_general.xhtml`:
 *
 * ```text
 * value 2 = Automatic, value 1 = Light, value 0 = Dark
 * ```
 *
 * `0` is Dark, not Light — inverting these two made the plugin pick colors for
 * the wrong theme. Returns `null` for Automatic/unset so the caller can fall
 * back to the actual platform preference.
 */
export function colorSchemePrefToLightMode(value: unknown): boolean | null {
  // `Number(null)` and `Number('')` are both 0, which would silently mean
  // "Dark"; only accept real numbers and non-empty numeric strings.
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null
    if (value === 1) return true
    if (value === 0) return false
    return null
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const numeric = Number(value)
    if (!Number.isFinite(numeric)) return null
    if (numeric === 1) return true
    if (numeric === 0) return false
  }
  return null
}

/**
 * Number of consecutive failed automatic lookups before an item is considered
 * blocked for a database.
 */
export function requiredRetryDays(count: number): number {
  if (count === 1) return 7
  if (count === 2) return 30
  if (count === 3) return 90
  return count > 3 ? 180 : 0
}

export function shouldRetryAfter(count: number, lastChecked: string, now: Date = new Date()): boolean {
  const requiredDays = requiredRetryDays(count)
  if (requiredDays === 0) return true
  const last = new Date(lastChecked)
  if (Number.isNaN(last.getTime())) return true
  return now.getTime() - last.getTime() > requiredDays * 24 * 60 * 60 * 1000
}
