/**
 * @file utils/pdfScrollStorage.ts
 * @description Persistance de la position de scroll du viewer PDF dans localStorage.
 */

export const DEFAULT_SCROLL_STORAGE_KEY = 'noticemaker-pdf-scroll-ratio'
export const SCROLL_SAVE_DELAY_MS = 150
const COLLAPSED_RATIO_THRESHOLD = 0.98
const MID_RATIO_MIN = 0.02
const MID_RATIO_MAX = 0.98

export function getSavedScrollRatio(storageKey = DEFAULT_SCROLL_STORAGE_KEY): number {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw === null) return 0
    const ratio = Number.parseFloat(raw)
    if (!Number.isFinite(ratio) || ratio < 0 || ratio > 1) return 0
    return ratio
  } catch {
    return 0
  }
}

export function saveScrollRatio(ratio: number, storageKey = DEFAULT_SCROLL_STORAGE_KEY): void {
  try {
    localStorage.setItem(storageKey, String(ratio))
  } catch {
    // localStorage indisponible
  }
}

export function clearSavedScrollRatio(storageKey = DEFAULT_SCROLL_STORAGE_KEY): void {
  try {
    localStorage.removeItem(storageKey)
  } catch {
    // Silencieux
  }
}

export function isCollapsedScrollSnapshot(
  newRatio: number,
  previousRatio: number,
  scrollHeight: number,
  previousScrollHeight: number,
): boolean {
  if (previousScrollHeight <= 0) return false
  const heightCollapsed = scrollHeight < previousScrollHeight * 0.5
  return (
    heightCollapsed &&
    newRatio >= COLLAPSED_RATIO_THRESHOLD &&
    previousRatio > MID_RATIO_MIN &&
    previousRatio < MID_RATIO_MAX
  )
}

export function createDebouncedScrollSaver(
  delayMs = SCROLL_SAVE_DELAY_MS,
  storageKey = DEFAULT_SCROLL_STORAGE_KEY,
) {
  let timeoutId: ReturnType<typeof setTimeout> | null = null
  let lastUserRatio = getSavedScrollRatio(storageKey)
  let lastScrollHeight = 0

  return {
    touch(area: HTMLElement) {
      if (timeoutId !== null) clearTimeout(timeoutId)

      timeoutId = setTimeout(() => {
        const { scrollHeight, clientHeight, scrollTop } = area
        const maxScroll = scrollHeight - clientHeight
        if (maxScroll > 0) {
          const ratio = scrollTop / maxScroll
          if (
            !isCollapsedScrollSnapshot(
              ratio,
              lastUserRatio,
              scrollHeight,
              lastScrollHeight,
            )
          ) {
            saveScrollRatio(ratio, storageKey)
            lastUserRatio = ratio
            lastScrollHeight = scrollHeight
          }
        }
        timeoutId = null
      }, delayMs)
    },
    cancel() {
      if (timeoutId !== null) clearTimeout(timeoutId)
      timeoutId = null
    },
  }
}

