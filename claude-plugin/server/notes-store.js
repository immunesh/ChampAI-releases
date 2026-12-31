// Finds and reads the meeting notes the Cuelyte AI desktop app keeps on this
// computer. Reading only: nothing in this folder may ever write, and there is
// no other copy of the notes to read from.
//
// In the app, this is the app's local-store.js (the file) and useDataDir() in
// the app's main.js (the folder). If either changes, this has to follow.

const fs = require('fs')
const os = require('os')
const path = require('path')

// The app is called "Cuelyte AI", but its data folder is pinned to "ChampAi" so
// that a rename never orphans anyone's notes. "champ-job-space" is the name from
// before 1.4.0, still used when the app could not move it.
const DATA_DIR_NAMES = ['ChampAi', 'champ-job-space']

const subfolders = (dir) => { try { return fs.readdirSync(dir).map((name) => path.join(dir, name)) } catch { return [] } }

/** Every folder the app may keep its data in on this computer (they need not exist). */
function userDataDirs({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  let bases
  if (platform === 'darwin') {
    bases = [path.join(home, 'Library', 'Application Support')]
  } else if (platform === 'win32') {
    bases = [env.APPDATA || path.join(home, 'AppData', 'Roaming')]
    // Windows gives an app from the Microsoft Store a private copy of %APPDATA%,
    // which other programs only see at its real place inside Packages.
    const packages = path.join(env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Packages')
    for (const pkg of subfolders(packages)) bases.push(path.join(pkg, 'LocalCache', 'Roaming'))
  } else {
    bases = [env.XDG_CONFIG_HOME || path.join(home, '.config')]
  }
  return bases.flatMap((base) => DATA_DIR_NAMES.map((name) => path.join(base, name)))
}

/**
 * The account folder to read: { dir, source }.
 *   source 'env'   CUELYTE_DATA_DIR. Used as it is, even when it holds no notes:
 *                  falling back could show another person's meetings.
 *   source 'auto'  the account whose notes changed last.
 *   source 'none'  nothing found; dir is null.
 */
function resolveDataDir(options = {}) {
  const env = options.env || process.env
  const chosen = String(env.CUELYTE_DATA_DIR || '').trim()
  if (chosen) return { dir: chosen, source: 'env' }

  let best = null
  for (const userData of userDataDirs(options)) {
    // Only users/: notes made while signed out sit beside it, in signed-out/,
    // and belong to nobody in particular.
    for (const dir of subfolders(path.join(userData, 'local-data', 'users'))) {
      if (path.basename(dir) === 'signed-out') continue
      try {
        const { mtimeMs } = fs.statSync(path.join(dir, 'notes.json'))
        if (!best || mtimeMs > best.mtimeMs) best = { dir, mtimeMs }
      } catch { /* an account without notes */ }
    }
  }
  return best ? { dir: best.dir, source: 'auto' } : { dir: null, source: 'none' }
}

/**
 * { status, notes } of one account folder, newest meeting first.
 * status: 'ok', 'missing' (no notes.json) or 'unreadable' (there is one, but it
 * is not valid). Never throws: a bad file is reported, not a crash.
 */
function loadNotes(dir) {
  if (!dir) return { status: 'missing', notes: [] }
  let raw
  try {
    raw = fs.readFileSync(path.join(dir, 'notes.json'), 'utf8')
  } catch (e) {
    const missing = e.code === 'ENOENT' || e.code === 'ENOTDIR'
    return { status: missing ? 'missing' : 'unreadable', notes: [] }
  }
  try {
    const { notes } = JSON.parse(raw)
    if (!Array.isArray(notes)) return { status: 'unreadable', notes: [] }
    return { status: 'ok', notes: notes.filter((n) => n && typeof n === 'object' && n.id).map(tidy).sort((a, b) => b.startedAt - a.startedAt) }
  } catch {
    return { status: 'unreadable', notes: [] }
  }
}

/** Just the notes; [] when there are none or the file cannot be read. */
const readNotes = (dir) => loadNotes(dir).notes

const time = (v) => (Number.isFinite(v) && v > 0 ? v : null)

/** One note with every field present, so the tools need no checks of their own. */
function tidy(n) {
  return {
    id: String(n.id),
    title: String(n.title || ''),
    summary: String(n.summary || ''),
    state: String(n.state || ''),
    mode: String(n.mode || ''),
    startedAt: time(n.startedAt) || 0,
    endedAt: time(n.endedAt),
    series: n.series && n.series.key ? { key: String(n.series.key), name: String(n.series.name || '') } : null,
    transcript: (Array.isArray(n.transcript) ? n.transcript : []).filter((l) => l && typeof l.text === 'string'),
  }
}

/**
 * ISO 8601 in this computer's time zone, e.g. 2026-12-30T10:00:00+05:30. Not
 * toISOString(): in UTC an early meeting falls on the day before, and Claude
 * would then report the wrong date.
 */
function localIso(ms) {
  if (!time(ms) || Number.isNaN(new Date(ms).getTime())) return null
  const offset = -new Date(ms).getTimezoneOffset()
  const two = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0')
  const local = new Date(ms + offset * 60000).toISOString().slice(0, 19)
  return `${local}${offset < 0 ? '-' : '+'}${two(offset / 60)}:${two(offset % 60)}`
}

/** A "since" input as ms. Throws a readable error for text that is not a date. */
function parseSince(since) {
  if (since === undefined || since === null || since === '') return null
  if (typeof since === 'number') return since
  const text = since.trim()
  if (/^\d{10,}$/.test(text)) return Number(text)
  // A bare date means that day here; Date.parse would take it as UTC.
  const ms = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00` : text)
  if (Number.isNaN(ms)) throw new Error(`"${since}" is not a date I can read. Use YYYY-MM-DD, for example 2026-12-01.`)
  return ms
}

/** The notes that match since and series_key, in the same order. */
function filterNotes(notes, { since, series_key: seriesKey } = {}) {
  const from = parseSince(since)
  return notes.filter((n) => (from === null || n.startedAt >= from) && (!seriesKey || (n.series && n.series.key === seriesKey)))
}

module.exports = { userDataDirs, resolveDataDir, loadNotes, readNotes, filterNotes, parseSince, localIso }
