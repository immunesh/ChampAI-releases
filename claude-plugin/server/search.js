// Keyword search over the notes: plain word matching, no index and no AI. A few
// hundred meetings are quick enough to read through on every search.

// Words that say nothing about the topic, in English and in Hindi written with
// Latin letters, so "budget pe kya decide hua tha" looks for budget and decide.
const STOPWORDS = new Set(('a an and are about at be by did do does for from had has have how i in is it me my of on or our ' +
  'that the their they this to was we were what when where which who why will with you your ' +
  'hai hain ho hua hui hue ka ke ki ko kya kab kaun kis me mein ne pe par se tha thi the wo ye aur').split(' '))

const MAX_SNIPPETS = 3
const AROUND = 80   // characters shown on each side of a match

/** The words to look for. All of them when the query is only common words. */
function queryTerms(query) {
  const words = [...new Set(String(query || '').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [])]
  const useful = words.filter((w) => !STOPWORDS.has(w))
  return useful.length ? useful : words
}

// Matches at the start of a word: "decide" finds "decided", "art" not "start".
const matcher = (term) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${term}`, 'giu')
const count = (text, re) => (text.match(re) || []).length

/** The text around position i, cut at spaces, on one line. */
function windowAt(text, i, length) {
  let from = Math.max(0, i - AROUND)
  let to = Math.min(text.length, i + length + AROUND)
  if (from > 0) { const s = text.indexOf(' ', from); if (s !== -1 && s < i) from = s + 1 }
  if (to < text.length) { const s = text.lastIndexOf(' ', to); if (s > i + length) to = s }
  const body = text.slice(from, to).replace(/\s+/g, ' ').trim()
  return { from, to, text: `${from > 0 ? '... ' : ''}${body}${to < text.length ? ' ...' : ''}` }
}

/** Up to MAX_SNIPPETS snippets, from the notes first and then from what was said. */
function buildSnippets(note, matchers, withTranscript) {
  const out = []
  const plain = note.summary.replace(/[#*>]/g, '')
  const shown = []
  for (const re of matchers) {
    for (const m of plain.matchAll(re)) {
      if (out.length >= MAX_SNIPPETS) return out
      if (shown.some((w) => m.index >= w.from && m.index < w.to)) continue
      const w = windowAt(plain, m.index, m[0].length)
      shown.push(w)
      out.push(w.text)
      break   // one per word, so every word of the query gets its turn
    }
  }
  if (withTranscript) {
    for (const line of note.transcript) {
      if (out.length >= MAX_SNIPPETS) return out
      const i = Math.min(...matchers.map((re) => { const at = line.text.search(re); return at === -1 ? Infinity : at }))
      if (i !== Infinity) out.push(`${line.who || 'Transcript'}: ${windowAt(line.text, i, 0).text}`)
    }
  }
  return out.length ? out : [note.title]
}

/** [{ note, score, snippets }], best first; equal scores newest first. */
function searchNotes(notes, query, { limit = 10, includeTranscript = true } = {}) {
  const matchers = queryTerms(query).map(matcher)
  const found = []
  for (const note of notes) {
    const said = includeTranscript ? note.transcript.map((l) => l.text).join('\n') : ''
    let score = 0
    for (const re of matchers) {
      const title = count(note.title, re)
      const summary = count(note.summary, re)
      const transcript = count(said, re)
      if (!title && !summary && !transcript) continue
      // A meeting with every word beats one that repeats a single word, and
      // the caps keep a long transcript from winning on length alone.
      score += 20 + Math.min(title, 2) * 5 + Math.min(summary, 4) * 2 + Math.min(transcript, 5)
    }
    if (score) found.push({ note, score })
  }
  return found
    .sort((a, b) => b.score - a.score || b.note.startedAt - a.note.startedAt)
    .slice(0, limit)
    .map((f) => ({ ...f, snippets: buildSnippets(f.note, matchers, includeTranscript) }))
}

module.exports = { queryTerms, searchNotes }
