import { describe, expect, it } from "vitest"
import type { ExportEvent } from "./export"
import { groupByWeek } from "./semester"
import type { EventType } from "./types"

// Vitest pins TZ to America/Chicago (see vitest.config.mts).

let n = 0
function ev(due_date: string, type: EventType = "homework"): ExportEvent {
  return {
    course: "CS 340",
    event: {
      id: `e${n++}`,
      title: "Thing",
      type,
      due_date,
      time: null,
      source_quote: "",
      page: 1,
      confidence: "high",
      verified: false,
    },
  }
}

describe("groupByWeek", () => {
  it("returns nothing for no events", () => {
    expect(groupByWeek([], "2026-08-24")).toEqual([])
  })

  it("runs weeks Monday to Sunday", () => {
    // Sun Sep 6 belongs with Mon Aug 31; Mon Sep 7 starts the next week.
    const weeks = groupByWeek([ev("2026-08-31"), ev("2026-09-06"), ev("2026-09-07")], "2026-08-31")
    expect(weeks.map((w) => [w.start, w.end, w.events.length])).toEqual([
      ["2026-08-31", "2026-09-06", 2],
      ["2026-09-07", "2026-09-13", 1],
    ])
  })

  it("numbers weeks from the week containing the term start", () => {
    // Term starts on a Wednesday: that Monday-Sunday week is week 1.
    const weeks = groupByWeek([ev("2026-08-26"), ev("2026-09-02")], "2026-08-26")
    expect(weeks.map((w) => w.number)).toEqual([1, 2])
  })

  it("numbers correctly across the Nov 1 2026 DST change", () => {
    const weeks = groupByWeek([ev("2026-10-26"), ev("2026-11-02"), ev("2026-11-09")], "2026-10-26")
    expect(weeks.map((w) => w.number)).toEqual([1, 2, 3])
    expect(weeks[0].end).toBe("2026-11-01")
  })

  it("gives no number before the term or without a term start", () => {
    expect(groupByWeek([ev("2026-08-20")], "2026-08-24")[0].number).toBeNull()
    expect(groupByWeek([ev("2026-08-25")], "")[0].number).toBeNull()
  })

  it("summarizes in type order with plurals", () => {
    const [week] = groupByWeek(
      [
        ev("2026-09-01", "other"),
        ev("2026-09-01", "other"),
        ev("2026-09-01", "homework"),
        ev("2026-09-01", "quiz"),
        ev("2026-09-01", "quiz"),
        ev("2026-09-01", "paper"),
        ev("2026-09-01", "exam"),
        ev("2026-09-01", "exam"),
      ],
      ""
    )
    expect(week.summary).toBe("2 exams, 1 paper, 2 quizzes, 1 homework, 2 other")
  })

  it("marks weeks heavier than average as busy", () => {
    const weeks = groupByWeek(
      [
        ev("2026-09-01", "exam"),
        ev("2026-09-02", "paper"),
        ev("2026-09-08"),
        ev("2026-09-09"),
        ev("2026-09-15"),
        ev("2026-09-16"),
      ],
      ""
    )
    // Loads 4, 2, 2: average 2.67, threshold 3.33.
    expect(weeks.map((w) => w.busy)).toEqual([true, false, false])
  })

  it("never marks a lone event busy", () => {
    expect(groupByWeek([ev("2026-09-01", "exam")], "")[0].busy).toBe(false)
    const weeks = groupByWeek([ev("2026-09-01", "exam"), ev("2026-09-08"), ev("2026-09-09")], "")
    expect(weeks[0].busy).toBe(false)
  })
})
