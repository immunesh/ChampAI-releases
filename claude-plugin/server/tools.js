// The five tools: what Claude is told about each (description, input) and what
// each returns. A handler takes (notes, input) and returns plain data, so the
// tests can call it without a server; index.js connects them to MCP.

const { z } = require('./schema')
const { filterNotes, localIso } = require('./notes-store')
const { parseActionItems, parseDecisions, isTranslated } = require('./action-items')
const { searchNotes } = require('./search')

// Clients cut or refuse very long results, so a page of transcript stops here
// even when the asked number of lines is not reached.
const MAX_RESULT_CHARS = 45000
const MIN_TRANSCRIPT_CHARS = 5000

/** A mistake in the input: its message is shown to Claude, which can correct it. */
class InputError extends Error {}

const since = z.union([z.string(), z.number()]).optional()
  .describe('Only meetings that started on or after this. A date like 2026-12-01 (this computer\'s time zone) or ms since 1970.')
const seriesKey = z.string().optional()
  .describe('Only meetings of this recurring series: the series.key that list_meetings returns.')

const minutes = (n) => (n.startedAt && n.endedAt && n.endedAt >= n.startedAt ? Math.max(1, Math.round((n.endedAt - n.startedAt) / 60000)) : null)
const preview = (summary) => summary.replace(/^##\s+.*$/gm, ' ').replace(/[#*>`]/g, '').replace(/^\s*-\s+/gm, '').replace(/\s+/g, ' ').trim().slice(0, 140)

function listMeetings(notes, { limit = 20, ...filter } = {}) {
  return filterNotes(notes, filter).slice(0, limit).map((n) => ({
    id: n.id,
    title: n.title,
    state: n.state,
    mode: n.mode,
    startedAt: n.startedAt,
    startedAtIso: localIso(n.startedAt),
    endedAt: n.endedAt,
    durationMinutes: minutes(n),
    series: n.series,
    lines: n.transcript.length,
    preview: preview(n.summary),
  }))
}

/** One page of the transcript, ended early when it gets too long. */
function transcriptPage(lines, offset, limit, maxChars) {
  const page = []
  let size = 0
  for (const l of lines.slice(offset, offset + limit)) {
    const line = { atIso: localIso(l.at), ...(l.who ? { who: l.who } : {}), text: l.text }
    size += JSON.stringify(line).length + 1
    // Always at least one line, or the next page would start at the same place.
    if (page.length && size > maxChars) break
    page.push(line)
  }
  const next = offset + page.length
  return { transcript: page, returned: page.length, total: lines.length, nextOffset: page.length && next < lines.length ? next : null }
}

function getMeeting(notes, { id, include_transcript: withTranscript = false, transcript_offset: offset = 0, transcript_limit: limit = 400 }) {
  const n = notes.find((x) => x.id === id)
  if (!n) throw new InputError(`There is no meeting with the id "${id}". Use list_meetings or search_meetings to find the right one.`)
  return {
    id: n.id,
    title: n.title,
    state: n.state,
    mode: n.mode,
    startedAt: n.startedAt,
    startedAtIso: localIso(n.startedAt),
    endedAt: n.endedAt,
    endedAtIso: localIso(n.endedAt),
    series: n.series,
    summary: n.summary,
    ...(withTranscript ? transcriptPage(n.transcript, offset, limit, Math.max(MIN_TRANSCRIPT_CHARS, MAX_RESULT_CHARS - JSON.stringify(n.summary).length)) : {}),
  }
}

function searchMeetings(notes, { query, limit = 10, include_transcript_matches: includeTranscript = true }) {
  return searchNotes(notes, query, { limit, includeTranscript }).map(({ note, score, snippets }) => ({
    id: note.id, title: note.title, startedAtIso: localIso(note.startedAt), score, snippets,
  }))
}

function getActionItems(notes, { since: from, series_key: key } = {}) {
  return filterNotes(notes, { since: from, series_key: key }).flatMap((n) =>
    parseActionItems(n.summary).map((item) => ({ meetingId: n.id, meetingTitle: n.title, startedAtIso: localIso(n.startedAt), ...item })))
}

function meetingMemory(notes, { series_key: key, limit = 4 }) {
  const series = filterNotes(notes, { series_key: key })
  if (!series.length) {
    const known = new Map(notes.filter((n) => n.series).map((n) => [n.series.key, n.series.name]))
    const list = [...known].map(([k, name]) => `${name} (series_key: ${k})`).join('; ')
    throw new InputError(`No meetings belong to the series "${key}". ${list ? `Known series: ${list}.` : 'None of the meetings belong to a recurring series yet.'}`)
  }
  // A meeting whose notes were never written has nothing to remember.
  const written = series.filter((n) => n.summary.trim()).slice(0, limit)
  const items = (n) => parseActionItems(n.summary).map((item) => ({ ...item, fromMeetingTitle: n.title }))
  return {
    seriesName: series[0].series.name,
    meetings: written.map((n) => ({ id: n.id, title: n.title, startedAtIso: localIso(n.startedAt) })),
    decisions: written.flatMap((n) => parseDecisions(n.summary)),
    // Cuelyte repeats a task that is still open in the next meeting's notes and
    // leaves out a finished one, so only the latest list says what is open.
    openActionItems: written.slice(0, 1).flatMap(items),
    earlierActionItems: written.slice(1).flatMap(items),
    ...(written.some((n) => isTranslated(n.summary))
      ? { note: 'Some of these notes are not in English, so their decisions could not be picked out. Read them with get_meeting.' }
      : {}),
  }
}

const TOOLS = [
  {
    name: 'list_meetings',
    title: 'List meetings',
    description: 'List the user\'s Cuelyte AI meetings, newest first: title, time, length, recurring series and a short preview. Start here to find "today\'s meeting", "last week\'s calls" or a meeting\'s id. state is "finished" once the notes are written; "ongoing" can also be a meeting that was stopped before its notes were written.',
    input: { limit: z.number().int().min(1).max(300).default(20).describe('The most meetings to return.'), since, series_key: seriesKey },
    run: listMeetings,
  },
  {
    name: 'get_meeting',
    title: 'Get one meeting',
    description: 'Get one meeting\'s full notes in Markdown (summary, key takeaways, decisions, action items, open questions). The notes are enough for most questions and for a follow-up email. Ask for the transcript only when exact words matter; it comes in pages: call again with transcript_offset set to nextOffset until that is null. In it, "You" is the user and "Others" is everyone else.',
    input: {
      id: z.string().describe('The meeting id from list_meetings or search_meetings.'),
      include_transcript: z.boolean().default(false),
      transcript_offset: z.number().int().min(0).default(0).describe('The first transcript line to return.'),
      transcript_limit: z.number().int().min(1).max(2000).default(400).describe('The most lines in this page. Fewer come back when they are long.'),
    },
    run: getMeeting,
  },
  {
    name: 'search_meetings',
    title: 'Search meetings',
    description: 'Find meetings where something was discussed, such as "what did we decide about the budget". Matches keywords in titles, notes and transcripts, and returns the best meetings with snippets. Use the few words that matter, in the language of the meeting; try other words when nothing is found.',
    input: {
      query: z.string().min(1).describe('Keywords, for example "budget Q4".'),
      limit: z.number().int().min(1).max(50).default(10),
      include_transcript_matches: z.boolean().default(true).describe('false = search only titles and notes.'),
    },
    run: searchMeetings,
  },
  {
    name: 'get_action_items',
    title: 'Get action items',
    description: 'List the action items of every matching meeting: owner, task and due date as written in the notes. due is the date at the end of the task, in brackets or in words such as "by Friday" (null when none was recognised, so check the task text too), often relative to that meeting\'s date. The list says what was assigned, not whether it has been done since.',
    input: { since, series_key: seriesKey, status: z.enum(['all']).default('all').describe('Only "all": Cuelyte does not track what is done.') },
    run: getActionItems,
  },
  {
    name: 'meeting_memory',
    title: 'Recall a recurring meeting',
    description: 'A short digest of the last meetings of one recurring series, for preparing the next one: what was decided and which tasks are open. openActionItems are from the latest meeting; earlierActionItems are from the ones before it and may be done or repeated.',
    input: {
      series_key: z.string().min(1).describe('The series.key that list_meetings returns.'),
      limit: z.number().int().min(1).max(20).default(4).describe('How many meetings to look back.'),
    },
    run: meetingMemory,
  },
]

module.exports = { TOOLS, InputError, listMeetings, getMeeting, searchMeetings, getActionItems, meetingMemory }
