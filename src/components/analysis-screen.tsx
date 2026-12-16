"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, CalendarRange, CircleAlert, LoaderCircle, RotateCw } from "lucide-react"
import { CourseInfoSection } from "@/components/course-info"
import { EventList } from "@/components/event-list"
import { ExportDialog } from "@/components/export-dialog"
import { SemesterView } from "@/components/semester-view"
import { ThemeToggle } from "@/components/theme-toggle"
import { Button, buttonVariants } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePlanner } from "@/lib/planner-store"
import { COURSE_FIELDS, courseFieldId, type SyllabusFile } from "@/lib/types"
import type { HighlightSource } from "@/components/pdf-viewer"

// Not a file id, so it can't collide with a tab.
const ALL_COURSES = "all-courses"

export function AnalysisScreen() {
  const router = useRouter()
  const { state } = usePlanner()
  const { files } = state
  const [activeId, setActiveId] = useState<string | null>(null)
  const active = files.find((f) => f.id === activeId) ?? files[0]
  // Kept here rather than per tab so it survives tab switches and feeds the export summary.
  const [missingSources, setMissingSources] = useState<Record<string, Set<string>>>({})
  const handleMissingSources = useCallback(
    (fileId: string, ids: Set<string>) => setMissingSources((prev) => ({ ...prev, [fileId]: ids })),
    []
  )

  // Nothing to review (direct visit or reload, since uploads aren't stored).
  useEffect(() => {
    if (files.length === 0) router.replace("/")
  }, [files.length, router])

  if (!active) return null

  const multi = files.length > 1
  const tabValue = activeId === ALL_COURSES && multi ? ALL_COURSES : active.id
  // Export comes after reviewing, so it sits at the end of each tab.
  const exportFooter = <ExportDialog files={files} missingSources={missingSources} />

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className={buttonVariants({ variant: "ghost", size: "icon" })}
            aria-label="Back to upload"
          >
            <ArrowLeft />
          </Link>
          <h1 className="text-xl font-semibold tracking-tight">Review your dates</h1>
        </div>
        <ThemeToggle className="ml-auto" />
      </header>

      <Tabs value={tabValue} onValueChange={(value) => setActiveId(value)}>
        {/* With many syllabi the tabs wrap onto more rows rather than scroll. */}
        {multi && (
          <TabsList className="max-w-full flex-wrap justify-start gap-1 group-data-horizontal/tabs:h-auto">
            {files.map((f) => (
              <TabsTrigger key={f.id} value={f.id} className="h-7 flex-none">
                {f.status === "processing" && <LoaderCircle className="animate-spin" />}
                {f.status === "error" && <CircleAlert className="text-destructive" />}
                <span className="max-w-48 truncate">{f.course?.name?.value ?? f.file.name}</span>
              </TabsTrigger>
            ))}
            <TabsTrigger value={ALL_COURSES} className="h-7 flex-none">
              <CalendarRange />
              All courses
            </TabsTrigger>
          </TabsList>
        )}
        {/* Kept mounted so every tab's quotes get checked, not just the tabs opened. */}
        {files.map((f) => (
          <TabsContent key={f.id} value={f.id} keepMounted>
            <FilePanel
              file={f}
              missingSources={missingSources[f.id]}
              onMissingSourcesChange={handleMissingSources}
              footer={exportFooter}
            />
          </TabsContent>
        ))}
        {multi && (
          <TabsContent value={ALL_COURSES}>
            <div className="flex flex-col gap-3">
              <SemesterView
                files={files}
                onOpenCourse={(id) => {
                  setActiveId(id)
                  window.scrollTo(0, 0)
                }}
              />
              <div className="pt-3">{exportFooter}</div>
            </div>
          </TabsContent>
        )}
      </Tabs>
    </main>
  )
}

// pdf.js needs browser APIs, so the viewer is never prerendered.
const PdfViewer = dynamic(() => import("@/components/pdf-viewer"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      Loading PDF viewer…
    </div>
  ),
})

const NO_MISSING = new Set<string>()

interface FilePanelProps {
  file: SyllabusFile
  missingSources: Set<string> | undefined
  onMissingSourcesChange: (fileId: string, ids: Set<string>) => void
  footer: React.ReactNode
}

function FilePanel({
  file,
  missingSources = NO_MISSING,
  onMissingSourcesChange,
  footer,
}: FilePanelProps) {
  const [selection, setSelection] = useState<{ id: string; fromPdf: boolean } | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const selectedId = selection?.id ?? null

  const selectFromList = useCallback((id: string) => setSelection({ id, fromPdf: false }), [])
  const selectFromPdf = useCallback((id: string) => {
    setSelection({ id, fromPdf: true })
    listRef.current
      ?.querySelector(`[data-source-row="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [])

  const reportMissing = useCallback(
    (ids: Set<string>) => onMissingSourcesChange(file.id, ids),
    [file.id, onMissingSourcesChange]
  )

  // Course fields and events share one list of things the viewer can highlight.
  const sources = useMemo<HighlightSource[]>(
    () => [
      ...COURSE_FIELDS.flatMap(({ key }) => {
        const field = file.course?.[key]
        return field ? [{ id: courseFieldId(key), quote: field.source_quote, page: field.page }] : []
      }),
      ...file.events.map((e) => ({ id: e.id, quote: e.source_quote, page: e.page, type: e.type })),
    ],
    [file.course, file.events]
  )

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div ref={listRef} className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold tracking-tight">
            {file.course?.name?.value ?? file.file.name}
          </h2>
          <p className="text-sm break-words text-muted-foreground">{file.file.name}</p>
        </div>
        {file.status === "done" && (
          <CourseInfoSection
            file={file}
            selectedId={selectedId}
            hoveredId={hoveredId}
            onSelect={selectFromList}
            onHover={setHoveredId}
            missingSources={missingSources}
          />
        )}
        {file.status === "done" && (
          <EventList
            file={file}
            selectedId={selectedId}
            hoveredId={hoveredId}
            onSelect={selectFromList}
            onHover={setHoveredId}
            missingSources={missingSources}
          />
        )}
        {file.status === "processing" && (
          <p className="text-sm text-muted-foreground">Still extracting dates from this file…</p>
        )}
        {file.status === "error" && <ExtractionFailed file={file} />}
        <div className="pt-3">{footer}</div>
      </div>

      <aside
        aria-label={`${file.file.name} preview`}
        className="h-[75dvh] overflow-hidden rounded-xl border bg-muted/40 lg:sticky lg:top-8 lg:h-[calc(100dvh-8rem)]"
      >
        <PdfViewer
          file={file.file}
          sources={sources}
          selectedId={selectedId}
          followSelection={!selection?.fromPdf}
          focusedId={hoveredId}
          onSelect={selectFromPdf}
          onFocusChange={setHoveredId}
          onMissingSourcesChange={reportMissing}
        />
      </aside>
    </div>
  )
}

function ExtractionFailed({ file }: { file: SyllabusFile }) {
  const { retryFile } = usePlanner()
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-4 text-sm">
      <p className="text-destructive">Couldn&apos;t extract dates from this file: {file.error}</p>
      <Button variant="outline" size="sm" onClick={() => retryFile(file.id)}>
        <RotateCw />
        Try again
      </Button>
    </div>
  )
}
