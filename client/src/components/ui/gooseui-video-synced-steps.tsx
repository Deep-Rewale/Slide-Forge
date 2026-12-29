"use client"

// Adapted from GooseUI Video Synced Steps (MIT, see gooseui-LICENSE.txt).
import * as React from "react"
import { cn } from "@/lib/utils"

export type VideoSyncedStep = {
  title: React.ReactNode
  description?: React.ReactNode
  /** Second of the video where this step begins */
  start: number
}

export type VideoSyncedStepsLabels = {
  play?: string
  pause?: string
  steps?: string
}

export type VideoSyncedStepsProps = Omit<React.ComponentProps<"div">, "children"> & {
  src: string
  poster?: string
  steps: VideoSyncedStep[]
  layout?: "side" | "stack"
  videoClassName?: string
  autoPlay?: boolean
  labels?: VideoSyncedStepsLabels
  onStepChange?: (index: number) => void
  /** Keep manual navigation separate from time-driven changes. */
  onStepSelect?: (index: number) => void
  seekRef?: React.Ref<(index: number) => void>
}

function Icon({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="currentColor">
      <path d={playing
        ? "M6 4h4v16H6zM14 4h4v16h-4z"
        : "M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"}
      />
    </svg>
  )
}

export function VideoSyncedSteps({
  src,
  poster,
  steps,
  layout = "side",
  videoClassName,
  autoPlay = true,
  labels,
  onStepChange,
  onStepSelect,
  seekRef,
  className,
  ...props
}: VideoSyncedStepsProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const listRef = React.useRef<HTMLOListElement>(null)
  const pausedRef = React.useRef(!autoPlay)
  const visibleRef = React.useRef(false)
  const reportedRef = React.useRef(-1)
  const pendingRef = React.useRef<number | null>(null)
  const [active, setActive] = React.useState(0)
  const [playing, setPlaying] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const [entered, setEntered] = React.useState(false)
  const onStepChangeRef = React.useRef(onStepChange)
  onStepChangeRef.current = onStepChange

  const ordered = React.useMemo(
    () => [...steps].sort((a, b) => a.start - b.start),
    [steps],
  )

  const report = React.useCallback((index: number) => {
    if (index === reportedRef.current) return
    reportedRef.current = index
    setActive(index)
    onStepChangeRef.current?.(index)
  }, [])

  React.useEffect(() => {
    const video = videoRef.current
    if (!video) return
    let frame = 0

    const update = () => {
      // Metadata, seeks and playback can all arrive in the same frame.
      cancelAnimationFrame(frame)
      const time = pendingRef.current ?? video.currentTime
      let index = 0
      ordered.forEach((step, i) => {
        if (time >= step.start) index = i
      })
      report(index)
      const start = ordered[index]?.start ?? 0
      const end = ordered[index + 1]?.start ??
        (Number.isFinite(video.duration) ? video.duration : start + 1)
      const ratio = Math.min(1, Math.max(0, (time - start) / (end - start)))
      listRef.current?.style.setProperty("--progress", String(ratio))
      if (!video.paused && !video.error) frame = requestAnimationFrame(update)
    }
    const onMetadata = () => {
      if (pendingRef.current !== null) {
        video.currentTime = pendingRef.current
        pendingRef.current = null
      }
      update()
    }
    const onPlayback = () => {
      setPlaying(!video.paused)
      update()
    }
    const onError = () => {
      cancelAnimationFrame(frame)
      setFailed(true)
      setPlaying(false)
    }

    const motion = matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-data: reduce)")
    const connection = (navigator as Navigator & {
      connection?: EventTarget & { saveData?: boolean }
    }).connection
    const syncVisibility = () => {
      if (!visibleRef.current || document.hidden || pausedRef.current) video.pause()
      else if (!video.error) video.play().catch(() => {})
    }
    const respectPreferences = () => {
      if (motion.matches || connection?.saveData) {
        pausedRef.current = true
        video.pause()
      }
    }
    respectPreferences()
    motion.addEventListener("change", respectPreferences)
    connection?.addEventListener?.("change", respectPreferences)
    document.addEventListener("visibilitychange", syncVisibility)

    const observer = window.IntersectionObserver && new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setEntered(true)
        visibleRef.current = entry.isIntersecting && entry.intersectionRatio >= 0.25
        syncVisibility()
      },
      { threshold: [0, 0.25] },
    )
    if (observer) observer.observe(video)
    else {
      setEntered(true)
      visibleRef.current = true
      pausedRef.current = true
    }

    const events: [string, () => void][] = [
      ["play", onPlayback],
      ["pause", onPlayback],
      ["seeked", update],
      ["loadedmetadata", onMetadata],
      ["error", onError],
    ]
    for (const [type, fn] of events) video.addEventListener(type, fn)
    onPlayback()
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      motion.removeEventListener("change", respectPreferences)
      connection?.removeEventListener?.("change", respectPreferences)
      document.removeEventListener("visibilitychange", syncVisibility)
      for (const [type, fn] of events) video.removeEventListener(type, fn)
    }
  }, [ordered, report, src])

  const toggle = () => {
    const video = videoRef.current
    if (!video) return
    if (failed) {
      setFailed(false)
      pendingRef.current = ordered[active]?.start ?? 0
      video.load()
    }
    pausedRef.current = !video.paused
    if (video.paused) video.play().catch(() => {})
    else video.pause()
  }

  const seekTo = (index: number) => {
    const video = videoRef.current
    const step = ordered[index]
    if (!video || !step) return
    report(index)
    listRef.current?.style.setProperty("--progress", "0")
    if (video.error) return
    // A direct fragment or first click can precede the very first media request.
    const time = step.start + 0.01
    if (!video.readyState) {
      pendingRef.current = time
      video.preload = "auto"
    } else video.currentTime = time
    if (!pausedRef.current && visibleRef.current && !document.hidden) video.play().catch(() => {})
  }
  React.useImperativeHandle(seekRef, () => seekTo)

  const moveFocus = (event: React.KeyboardEvent, index: number) => {
    const count = ordered.length
    const next = (index + 1) % count
    const previous = (index + count - 1) % count
    const target = { ArrowDown: next, ArrowRight: next, ArrowUp: previous,
      ArrowLeft: previous, Home: 0, End: count - 1 }[event.key]
    if (target === undefined) return
    event.preventDefault()
    listRef.current?.querySelectorAll("button")[target]?.focus()
  }
  const playbackLabel = failed ? "Retry video" : playing
    ? (labels?.pause ?? "Pause video")
    : (labels?.play ?? "Play video")

  return (
    <div
      data-slot="video-synced-steps"
      data-layout={layout}
      className={cn(
        layout === "side"
          ? "grid items-center gap-4 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] sm:gap-6"
          : "flex flex-col gap-4",
        className,
      )}
      {...props}
    >
      <div data-slot="video-step-media" className="relative min-w-0">
        <video
          ref={videoRef}
          src={src}
          poster={entered ? poster : undefined}
          muted
          loop
          playsInline
          preload="none"
          aria-hidden
          tabIndex={-1}
          className={cn(
            "aspect-video w-full rounded-lg border border-ink-100 bg-ink-50 object-cover",
            videoClassName,
          )}
        />
        <div data-slot="video-step-controls">
          <button
            data-slot="video-step-playback"
            type="button"
            onClick={toggle}
            aria-label={playbackLabel}
            className="absolute right-2 bottom-2 inline-flex size-8 cursor-pointer items-center justify-center rounded-full bg-paper/80 text-ink-950 shadow-sm backdrop-blur transition-colors hover:bg-paper focus-visible:[box-shadow:var(--focus-mark)]"
          >
            <Icon playing={playing} />
            <span className="hidden">{playbackLabel}</span>
          </button>
          {failed && (
            <span data-slot="video-step-error" role="status" className="absolute bottom-2 left-2 max-w-[calc(100%-3.5rem)] rounded bg-paper px-2 py-1 text-xs">
              Video unavailable. Try again or read the steps.
            </span>
          )}
        </div>
      </div>

      <ol
        ref={listRef}
        aria-label={labels?.steps ?? "Steps"}
        className="flex min-w-0 flex-col gap-1.5"
      >
        {ordered.map((step, index) => {
          const isActive = index === active
          return (
            <li key={`${step.start}-${index}`}>
              <button
                type="button"
                onClick={() => {
                  if (!visibleRef.current) videoRef.current?.scrollIntoView({ block: "center" })
                  seekTo(index)
                  onStepSelect?.(index)
                }}
                onKeyDown={(event) => moveFocus(event, index)}
                aria-current={isActive ? "step" : undefined}
                className={cn(
                  "group relative flex w-full cursor-pointer items-start gap-3 overflow-hidden rounded-lg border px-3 py-2.5 text-left transition-colors duration-300",
                  isActive
                    ? "border-ink-100 bg-panel text-ink-950 shadow-sm"
                    : "border-transparent text-ink-500 hover:bg-ink-50/60 hover:text-ink-950",
                )}
              >
                <span
                  data-slot="video-step-number"
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full font-semibold text-xs tabular-nums transition-colors",
                    isActive ? "bg-brand text-brand-ink" : "bg-ink-50",
                    index < active && "text-ink-950",
                  )}
                >
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span data-slot="video-step-title" className="block font-medium text-sm leading-6">
                    {step.title}
                  </span>
                  {step.description ? (
                    <span data-slot="video-step-description" className="grid grid-rows-[0fr] text-ink-500 text-xs leading-5 opacity-0 transition-[grid-template-rows,opacity] duration-300 group-aria-[current=step]:grid-rows-[1fr] group-aria-[current=step]:opacity-100 motion-reduce:transition-none">
                      <span className="overflow-hidden">{step.description}</span>
                    </span>
                  ) : null}
                </span>
                <span
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-brand group-aria-[current=step]:scale-x-(--progress)"
                />
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
