// Reads the sections of a meeting's notes: its action items and its decisions.
//
// The notes are Markdown written by the AI in a fixed shape (NOTES_SYSTEM in
// the app's notes.js): "## Action items" with bullets like
//   - **Priya:** send the budget (Friday)
// The headings are only in English when the notes are. For notes in another
// language the shape of the bullets decides, as in the app's meeting-memory.js.

const ENGLISH_HEADING = /^(?:summary|key takeaways|decisions|action items|open questions)$/i
const ACTION_HEADING = /action|to-?dos?|tasks?|next steps/i
const BULLET = /^\s*[-*•]\s+/
// "**Owner:** task", also with the colon outside the bold or full width.
const OWNED = /^\*\*\s*([^*\n]{1,60}?)\s*[:：]?\s*\*\*\s*[:：]?\s*(.+)$/
// The app ends a task with this when it was left over from the last meeting and
// nobody mentioned it. It is not a due date.
const CARRIED_OVER = /\s*[(（]\s*carried over\s*[)）]\s*\.?$/i
const DUE = /\s*[(（]([^()（）]+)[)）]\s*\.?$/
// The AI also writes the date into the sentence: "Bring the samples by Friday."
// Only at its end, and only words that are surely a time: "by email" is not.
const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day'
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const DATE = `(?:\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?)(?:,? \\d{4})?|${MONTH}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{2,4})?|the \\d{1,2}(?:st|nd|rd|th)`
const CLOCK = '(?:\\d{1,2}(?::\\d{2})? ?[ap]\\.?m|\\d{1,2}:\\d{2}|noon|midnight)'
const PART = '(?:morning|afternoon|evening|night)'
const WHEN = `(?:(?:(?:next|this|coming) )?${DAY}(?:,? (?:${DATE}))?|today|tonight|tomorrow|${DATE})(?: ${PART})?(?:,? (?:at |by )?${CLOCK})?|${CLOCK}(?: (?:on )?(?:${DAY}|today|tomorrow))?|(?:the )?(?:end|start|beginning) of (?:the |this |next )?(?:day|week|month|quarter|year|${DAY}|${MONTH})|(?:the )?next (?:week|month|class|lecture|lesson|session|meeting|call)`
const DUE_IN_WORDS = new RegExp(`\\s((?:by|before|on|due(?: by| on)?) (?:${WHEN})|tonight|tomorrow(?: ${PART})?)\\s*\\.?$`, 'i')

/** [{ heading, bullets }] for each "## " section. */
function sections(summary) {
  return String(summary || '').replace(/\r\n/g, '\n').split(/^(?=##\s)/m)
    .map((text) => {
      const lines = text.split('\n')
      const heading = /^##\s+(.*)$/.exec(lines[0])
      return heading && {
        heading: heading[1].replace(/[*:]/g, '').trim(),
        bullets: lines.filter((l) => BULLET.test(l)).map((l) => l.replace(BULLET, '').trim()).filter(Boolean),
      }
    })
    .filter(Boolean)
}

/** True when the notes have sections but none of the English headings. */
function isTranslated(summary) {
  const all = sections(summary)
  return all.length > 0 && !all.some((s) => ENGLISH_HEADING.test(s.heading))
}

function actionSection(summary) {
  const all = sections(summary)
  const named = all.find((s) => /^action items$/i.test(s.heading)) || all.find((s) => ACTION_HEADING.test(s.heading))
  if (named || !isTranslated(summary)) return named || null
  // Action items come after takeaways and decisions, so the last section made
  // mostly of "**Owner:** task" bullets is the one.
  return all.filter((s) => s.bullets.filter((b) => OWNED.test(b)).length > s.bullets.length / 2).pop() || null
}

/**
 * One bullet as { owner, task, due }, worded exactly as in the notes. A date in
 * brackets is taken out of the task; one in the sentence stays there as well.
 */
function parseBullet(bullet) {
  const owned = OWNED.exec(bullet)
  let task = (owned ? owned[2] : bullet).trim().replace(CARRIED_OVER, '')
  const due = DUE.exec(task)
  // A bullet that is nothing but brackets is the task itself.
  const bracketed = due && due.index > 0
  if (bracketed) task = task.slice(0, due.index)
  task = task.trim()
  const inWords = bracketed ? null : DUE_IN_WORDS.exec(task)
  return { owner: owned ? owned[1] : 'Unassigned', task, due: bracketed ? due[1].trim() : inWords ? inWords[1] : null }
}

/** [{ owner, task, due|null }] of one meeting; [] when it has no action items. */
function parseActionItems(summary) {
  const section = actionSection(summary)
  return section ? section.bullets.map(parseBullet) : []
}

/** The bullets under "## Decisions". Found by name, so English notes only. */
function parseDecisions(summary) {
  const section = sections(summary).find((s) => /^decisions$/i.test(s.heading))
  return section ? section.bullets : []
}

module.exports = { parseActionItems, parseDecisions, isTranslated }
