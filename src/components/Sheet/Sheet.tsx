import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../lib/utils'
import { useExitTransition } from '../../lib/useExitTransition'
import { resolveAccent } from '../../lib/accent'
import { TONE_BORDER, TONE_FILL } from '../../tokens/tones'
import { ThemeContext } from '../Theme/ThemeProvider'
import { playCue } from '../../sound'

export type SheetSide = 'bottom' | 'top' | 'right' | 'left'
export type SheetTone =
  | 'rose'
  | 'peach'
  | 'lemon'
  | 'mint'
  | 'sky'
  | 'lavender'
  | 'lilac'
  | 'neutral'
export type SheetSize = 'sm' | 'default' | 'lg' | 'full'

export interface SheetProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  trigger?: ReactNode
  title?: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  /** Edge the panel is anchored to. Defaults to `bottom` (mobile-first). */
  side?: SheetSide
  size?: SheetSize
  /** Show the close button and enable swipe-to-dismiss. Defaults to `true`. */
  closable?: boolean
  closeOnOverlay?: boolean
  /** Show a grab handle on bottom sheets. The header can also be dragged. Defaults to `true`. */
  handle?: boolean
  /** Accessible label for the close button. Defaults to `"Close"`. */
  closeLabel?: string
  tone?: SheetTone
  accentColor?: string
  /** Panel border radius in px. Defaults to `24`. */
  radius?: number
  /** Extra info announced to screen readers while open. */
  ariaLabel?: string
  className?: string
}

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

const SIZE_W: Record<SheetSize, string> = {
  sm: '340px',
  default: '420px',
  lg: '560px',
  full: '100vw',
}

const SIZE_H: Record<SheetSize, string> = {
  sm: '42dvh',
  default: '68dvh',
  lg: '88dvh',
  full: '100dvh',
}

const SIDE_CLASS: Record<SheetSide, string> = {
  right: 'inset-y-0 right-0 h-full border-l',
  left: 'inset-y-0 left-0 h-full border-r',
  top: 'inset-x-0 top-0 w-full border-b',
  bottom: 'inset-x-0 bottom-0 w-full border-t',
}

const XIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
)

interface SheetDrag {
  pointerId: number
  target: HTMLDivElement
  start: number
  offset: number
  extent: number
  startTime: number
}

export function Sheet({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  footer,
  side = 'bottom',
  size = 'default',
  closable = true,
  closeOnOverlay = true,
  handle = true,
  closeLabel = 'Close',
  tone = 'lavender',
  accentColor: accentColorProp,
  radius = 24,
  ariaLabel,
  className,
}: SheetProps) {
  const autoId = useId()
  const titleId = `sheet-title-${autoId}`
  const descId = description ? `sheet-desc-${autoId}` : undefined

  const { accentColor: ctxAccent } = useContext(ThemeContext)
  const { fill: accentFill, border: accentBorder } = resolveAccent(
    tone,
    TONE_FILL,
    TONE_BORDER,
    accentColorProp ?? ctxAccent,
  )

  const isControlled = openProp !== undefined
  const [openUncontrolled, setOpenUncontrolled] = useState(defaultOpen)
  const isOpen = isControlled ? openProp! : openUncontrolled

  const backdropRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const dragRef = useRef<SheetDrag | null>(null)
  const present = useExitTransition(isOpen, backdropRef, panelRef)

  useEffect(() => {
    if (isOpen) {
      if (previousFocusRef.current == null) {
        previousFocusRef.current = (document.activeElement as HTMLElement | null) ?? null
      }
      playCue('open')
    } else if (previousFocusRef.current) {
      playCue('close')
    }
  }, [isOpen])

  // Return focus to the trigger once the exit animation finishes.
  useEffect(() => {
    if (present) return
    const previous = previousFocusRef.current
    previousFocusRef.current = null
    if (previous && document.contains(previous)) previous.focus()
  }, [present])

  const close = useCallback(() => {
    if (!isControlled) setOpenUncontrolled(false)
    onOpenChange?.(false)
  }, [isControlled, onOpenChange])

  const open = useCallback(() => {
    if (!isControlled) setOpenUncontrolled(true)
    onOpenChange?.(true)
  }, [isControlled, onOpenChange])

  useEffect(() => {
    if (present) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = prev
      }
    }
  }, [present])

  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [isOpen, close])

  useEffect(() => {
    if (!isOpen) return
    const panel = panelRef.current
    if (!panel) return
    const first = panel.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? panel).focus({ preventScroll: true })
  }, [isOpen])

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return
    const panel = panelRef.current
    if (!panel) return
    const els = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => !el.closest('[disabled]'),
    )
    if (els.length === 0) return
    const first = els[0]
    const last = els[els.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  const isVerticalEdge = side === 'bottom' || side === 'top'
  const dragDirection = side === 'bottom' || side === 'right' ? 1 : -1
  const dragAxis = (e: PointerEvent<HTMLDivElement>) => (isVerticalEdge ? e.clientY : e.clientX)

  const resetDrag = useCallback(() => {
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    if (drag.target.hasPointerCapture?.(drag.pointerId)) {
      drag.target.releasePointerCapture(drag.pointerId)
    }
    panelRef.current?.removeAttribute('data-dragging')
    panelRef.current?.style.removeProperty('--sk-sheet-drag')
  }, [])

  useLayoutEffect(() => resetDrag, [isOpen, side, closable, resetDrag])

  const dragEvents = {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      const panel = panelRef.current
      if (!panel || !e.isPrimary || e.button !== 0 || dragRef.current) return
      if (e.target instanceof Element && e.target.closest(`${FOCUSABLE},[contenteditable]`)) return

      const rect = panel.getBoundingClientRect()
      const edgeGap = {
        bottom: rect.bottom - document.documentElement.clientHeight,
        top: -rect.top,
        right: rect.right - document.documentElement.clientWidth,
        left: -rect.left,
      }
      const offset = Math.max(0, edgeGap[side])
      dragRef.current = {
        pointerId: e.pointerId,
        target: e.currentTarget,
        start: dragAxis(e),
        offset,
        extent: isVerticalEdge ? rect.height : rect.width,
        startTime: e.timeStamp,
      }
      e.currentTarget.setPointerCapture?.(e.pointerId)
      panel.setAttribute('data-dragging', '')
      panel.style.setProperty('--sk-sheet-drag', `${offset * dragDirection}px`)
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      const distance = (dragAxis(e) - drag.start) * dragDirection
      const offset = Math.max(0, Math.min(drag.extent, drag.offset + distance))
      panelRef.current?.style.setProperty('--sk-sheet-drag', `${offset * dragDirection}px`)
    },
    onPointerUp(e: PointerEvent<HTMLDivElement>) {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      const distance = (dragAxis(e) - drag.start) * dragDirection
      const flick = distance >= 24 && distance / Math.max(1, e.timeStamp - drag.startTime) > 0.5
      resetDrag()
      if (flick || distance >= Math.min(96, drag.extent * 0.35)) close()
    },
    onPointerCancel(e: PointerEvent<HTMLDivElement>) {
      if (dragRef.current?.pointerId === e.pointerId) resetDrag()
    },
    onLostPointerCapture(e: PointerEvent<HTMLDivElement>) {
      if (dragRef.current?.pointerId === e.pointerId) resetDrag()
    },
  }
  const canDrag = isOpen && closable
  const dragClass = canDrag
    ? cn(
        'cursor-grab select-none active:cursor-grabbing',
        isVerticalEdge ? '[touch-action:pan-x_pinch-zoom]' : '[touch-action:pan-y_pinch-zoom]',
      )
    : undefined
  const radiusStyle = isVerticalEdge
    ? {
        borderTopLeftRadius: side === 'bottom' ? radius : 0,
        borderTopRightRadius: side === 'bottom' ? radius : 0,
        borderBottomLeftRadius: side === 'top' ? radius : 0,
        borderBottomRightRadius: side === 'top' ? radius : 0,
      }
    : {
        borderTopLeftRadius: side === 'right' ? radius : 0,
        borderBottomLeftRadius: side === 'right' ? radius : 0,
        borderTopRightRadius: side === 'left' ? radius : 0,
        borderBottomRightRadius: side === 'left' ? radius : 0,
      }

  const panelStyle: CSSProperties = {
    ...(isVerticalEdge
      ? { maxHeight: SIZE_H[size], width: '100%' }
      : { width: SIZE_W[size], maxWidth: '92vw', height: '100%' }),
    ...radiusStyle,
    background: 'var(--sk-bg)',
    backdropFilter: 'blur(18px)',
    WebkitBackdropFilter: 'blur(18px)',
    boxShadow: '0 24px 60px -12px var(--sk-shadow-a), 0 8px 24px -4px var(--sk-shadow-b)',
    borderColor: 'var(--sk-border)',
    paddingBottom: side !== 'top' ? 'env(safe-area-inset-bottom)' : undefined,
    paddingTop: side !== 'bottom' ? 'env(safe-area-inset-top)' : undefined,
    paddingLeft: side !== 'right' ? 'env(safe-area-inset-left)' : undefined,
    paddingRight: side !== 'left' ? 'env(safe-area-inset-right)' : undefined,
  }

  const triggerElement = trigger && (
    <span onClick={open} style={{ display: 'contents' }}>
      {trigger}
    </span>
  )

  if (!present) return <>{triggerElement}</>

  const portal = createPortal(
    <div
      role="presentation"
      data-open={isOpen}
      className="sk-sheet-overlay fixed inset-0 z-50 overflow-clip"
    >
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="sk-sheet-backdrop absolute inset-0"
        onClick={isOpen && closeOnOverlay ? close : undefined}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-hidden={!isOpen || undefined}
        inert={!isOpen}
        data-side={side}
        aria-label={title == null ? ariaLabel : undefined}
        aria-labelledby={title != null ? titleId : undefined}
        aria-describedby={descId}
        tabIndex={-1}
        style={panelStyle}
        onKeyDown={handleKeyDown}
        className={cn(
          'sk-sheet-panel absolute flex flex-col font-sans outline-none',
          SIDE_CLASS[side],
          className,
        )}
      >
        {handle && side === 'bottom' ? (
          <div
            {...(canDrag ? dragEvents : undefined)}
            className={cn(
              'flex h-8 shrink-0 items-center justify-center pointer-coarse:h-11',
              dragClass,
            )}
            aria-hidden="true"
          >
            <div className="h-1 w-10 rounded-full bg-[var(--sk-border-strong)]" />
          </div>
        ) : null}

        {(title != null || description != null || closable) && (
          <div
            {...(canDrag ? dragEvents : undefined)}
            className={cn(
              'flex shrink-0 items-start justify-between gap-3 border-b border-[var(--sk-border-subtle)] px-[20px] pt-[16px] pb-[13px]',
              dragClass,
            )}
          >
            <div className="min-w-0 flex-1">
              {title != null && (
                <div
                  id={titleId}
                  className="text-[15px] leading-snug font-semibold text-[var(--sk-text)]"
                >
                  {title}
                </div>
              )}
              {description != null && (
                <div
                  id={descId}
                  className="mt-1 text-[12px] leading-snug text-[var(--sk-text-desc)]"
                >
                  {description}
                </div>
              )}
            </div>
            {closable && (
              <button
                type="button"
                aria-label={closeLabel}
                onClick={close}
                className="flex size-[30px] shrink-0 cursor-pointer items-center justify-center rounded-[9px] text-[var(--sk-text-muted)] outline-none transition-colors duration-100 hover:bg-[var(--sk-surface-filled)] hover:text-[var(--sk-text)] focus-visible:ring-2 focus-visible:ring-[var(--sk-border-strong)] pointer-coarse:size-11"
                style={{ color: accentBorder }}
              >
                <XIcon />
              </button>
            )}
          </div>
        )}

        <div className="sk-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-[20px] py-[18px] text-[13px] leading-relaxed text-[var(--sk-text)]">
          {children}
        </div>

        {footer != null && (
          <div className="flex shrink-0 items-center justify-end gap-[10px] border-t border-[var(--sk-border-subtle)] px-[20px] py-[14px]">
            {footer}
          </div>
        )}

        <div
          className="pointer-events-none absolute inset-x-[15%] top-0 h-[2px]"
          style={{
            background: `linear-gradient(90deg, transparent, ${accentFill}cc, transparent)`,
          }}
        />
      </div>
    </div>,
    document.body,
  )

  return (
    <>
      {triggerElement}
      {portal}
    </>
  )
}
