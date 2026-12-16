"use client"

import { format, parseISO } from "date-fns"
import { TypeBadge } from "@/components/event-row"
import { Badge } from "@/components/ui/badge"
import { collectExportEvents } from "@/lib/export"
import { formatDate, formatTime } from "@/lib/format"
import { usePlanner } from "@/lib/planner-store"
import { groupByWeek } from "@/lib/semester"
import type { SyllabusFile } from "@/lib/types"

interface SemesterViewProps {
  files: SyllabusFile[]
  onOpenCourse: (fileId: string) => void
}

const shortDate = (iso: string) => format(parseISO(iso), "MMM d")

export function SemesterView({ files, onOpenCourse }: SemesterViewProps) {
  const { state } = usePlanner()
  const { dated, undatedCount } = collectExportEvents(files)
  const weeks = groupByWeek(dated, state.termStart)
  const pending = files.filter((f) => f.status !== "done").length

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-tight">All courses</h2>
        <p className="text-sm text-muted-foreground">
          Every course&apos;s dates, week by week. Busy weeks have more due than your average week;
          exams, papers, and projects count double.
        </p>
        {pending > 0 && (
          <p className="text-sm text-muted-foreground">
            {pending === 1 ? "1 syllabus isn't" : `${pending} syllabi aren't`} included yet.
          </p>
        )}
        {undatedCount > 0 && (
          <p className="text-sm text-muted-foreground">
            {undatedCount} {undatedCount === 1 ? "event without a date isn't" : "events without a date aren't"}{" "}
            shown.
          </p>
        )}
      </div>

      {weeks.length === 0 ? (
        <div className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          No dated events yet.
        </div>
      ) : (
        weeks.map((week) => {
          const range = `${shortDate(week.start)} – ${shortDate(week.end)}`
          return (
            <section key={week.start} className="flex flex-col gap-2" aria-label={range}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="text-sm font-semibold">
                  {week.number !== null ? `Week ${week.number}` : range}
                </h3>
                {week.number !== null && <span className="text-sm text-muted-foreground">{range}</span>}
                {week.busy && <Badge>Busy week</Badge>}
                <span className="text-sm text-muted-foreground">{week.summary}</span>
              </div>
              <ul className="flex flex-col divide-y rounded-xl border">
                {week.events.map(({ course, event }) => {
                  const owner = files.find((f) => f.events.some((e) => e.id === event.id))
                  return (
                    <li
                      key={event.id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:gap-3"
                    >
                      <div className="flex shrink-0 gap-2 text-sm sm:block sm:w-24">
                        <p className="font-medium">{formatDate(event.due_date)}</p>
                        {event.time && <p className="text-muted-foreground">{formatTime(event.time)}</p>}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <p className="text-sm font-medium">{event.title}</p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <TypeBadge type={event.type} />
                          <button
                            type="button"
                            onClick={() => owner && onOpenCourse(owner.id)}
                            aria-label={`Open ${course}`}
                            className="rounded text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                          >
                            {course}
                          </button>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })
      )}
    </div>
  )
}
