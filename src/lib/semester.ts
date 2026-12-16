import { addDays, differenceInCalendarWeeks, format, parseISO, startOfWeek } from "date-fns"
import type { ExportEvent } from "@/lib/export"
import type { EventType } from "@/lib/types"

export interface Week {
  /** Monday and Sunday, ISO dates. */
  start: string
  end: string
  /** 1 for the week containing the term start; null before it or without a term start. */
  number: number | null
  events: ExportEvent[]
  /** "2 exams, 1 paper" */
  summary: string
  busy: boolean
}

const SUMMARY_ORDER: [EventType, string, string][] = [
  ["exam", "exam", "exams"],
  ["paper", "paper", "papers"],
  ["project", "project", "projects"],
  ["quiz", "quiz", "quizzes"],
  ["homework", "homework", "homework"],
  ["other", "other", "other"],
]
const HEAVY: EventType[] = ["exam", "paper", "project"]

const MONDAY = { weekStartsOn: 1 } as const
const iso = (d: Date) => format(d, "yyyy-MM-dd")

function summarize(events: ExportEvent[]) {
  return SUMMARY_ORDER.flatMap(([type, one, many]) => {
    const n = events.filter((e) => e.event.type === type).length
    return n ? [`${n} ${n === 1 ? one : many}`] : []
  }).join(", ")
}

const load = (events: ExportEvent[]) =>
  events.reduce((sum, e) => sum + (HEAVY.includes(e.event.type) ? 2 : 1), 0)

/** Weeks (Monday to Sunday) that have events, in date order. */
export function groupByWeek(events: ExportEvent[], termStart: string): Week[] {
  const byWeek = new Map<string, ExportEvent[]>()
  for (const e of events) {
    const monday = iso(startOfWeek(parseISO(e.event.due_date), MONDAY))
    byWeek.set(monday, [...(byWeek.get(monday) ?? []), e])
  }

  const term = termStart ? parseISO(termStart) : null
  const weeks = [...byWeek.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([start, weekEvents]) => {
      const monday = parseISO(start)
      // Calendar-week difference ignores clock time, so a DST change can't shift it.
      const n = term ? differenceInCalendarWeeks(monday, term, MONDAY) + 1 : null
      return {
        start,
        end: iso(addDays(monday, 6)),
        number: n !== null && n >= 1 ? n : null,
        events: weekEvents,
        summary: summarize(weekEvents),
        busy: false,
      }
    })

  // Relative to the average: a fixed count would flag most weeks once someone has several courses.
  const average = weeks.reduce((sum, w) => sum + load(w.events), 0) / (weeks.length || 1)
  for (const w of weeks) w.busy = w.events.length >= 2 && load(w.events) >= 1.25 * average
  return weeks
}
