import { useLayoutEffect, useState, type RefObject } from 'react'

/** Keep a closing surface mounted while its CSS exit transitions are still running. */
export function useExitTransition(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
  slideRef?: RefObject<HTMLElement | null>,
) {
  const [present, setPresent] = useState(open)

  useLayoutEffect(() => {
    if (open) {
      setPresent(true)
      return
    }

    const transitions = [
      ...(ref.current?.getAnimations?.() ?? []),
      ...(slideRef?.current?.getAnimations?.() ?? []),
    ].filter(
      (animation) =>
        'transitionProperty' in animation &&
        (animation.transitionProperty === 'opacity' ||
          animation.transitionProperty === 'translate' ||
          animation.transitionProperty === 'backdrop-filter' ||
          animation.transitionProperty === '-webkit-backdrop-filter'),
    )
    if (transitions.length === 0) {
      setPresent(false)
      return
    }

    let active = true
    // Transitions can finish at different times when an entrance reverses mid-flight.
    void Promise.allSettled(transitions.map((animation) => animation.finished)).then(() => {
      if (active) setPresent(false)
    })
    return () => {
      active = false
    }
  }, [open, ref, slideRef])

  return open || present
}
