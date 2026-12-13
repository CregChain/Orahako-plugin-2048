import type { DerivedComponentProps, HapticEffect, SlotComponent } from "@orahako/sdk"
import { Button } from "@orahako/ui-primitives"
import { useCallback, useEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react"
import type { Game2048Dictionary } from "./dictionary"
import { BOARD_SIZE, type Direction, type Tile } from "./engine"
import type { Game2048StoreInstance } from "./store"

const SWIPE_THRESHOLD_PX = 24
const BOARD_CELLS = Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, idx) => idx)

export interface Game2048PageInject {
  readonly performHaptic: (effect: HapticEffect) => void
}

export type Game2048PageProps = DerivedComponentProps<
  Record<string, never>,
  Game2048Dictionary,
  undefined,
  Game2048StoreInstance,
  Game2048PageInject
>

function tilePositionStyle(tile: Tile): CSSProperties {
  const x = `calc(${tile.col} * (100% + var(--g2048-gap)))`
  const y = `calc(${tile.row} * (100% + var(--g2048-gap)))`
  return {
    transform: `translate3d(${x}, ${y}, 0)`,
  }
}

function tileValueKey(value: number): string {
  return value <= 2048 ? String(value) : "super"
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable
}

export const Game2048Page: SlotComponent<Game2048PageProps> = ({
  t,
  useStore,
  actions,
  performHaptic,
}) => {
  const tiles = useStore((state) => state.tiles)
  const score = useStore((state) => state.score)
  const bestScore = useStore((state) => state.bestScore)
  const won = useStore((state) => state.won)
  const keepPlaying = useStore((state) => state.keepPlaying)
  const over = useStore((state) => state.over)
  const moveCount = useStore((state) => state.moveCount)
  const lastScoreDelta = useStore((state) => state.lastScoreDelta)
  const canUndo = useStore((state) => state.history.length > 0)

  const pointerOriginRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const showWinOverlay = won && !keepPlaying

  const handleMove = useCallback(
    (direction: Direction) => {
      const outcome = actions.move(direction)
      if (!outcome.moved) {
        performHaptic("reject")
        return
      }
      if (outcome.justWon) {
        performHaptic("confirm")
      } else if (outcome.justOver) {
        performHaptic("reject")
      } else if (outcome.merged) {
        performHaptic("tap")
      } else {
        performHaptic("segmentTick")
      }
    },
    [actions, performHaptic]
  )

  const handleUndo = useCallback(() => {
    if (actions.undo()) {
      performHaptic("segmentTick")
    }
  }, [actions, performHaptic])

  const handleNewGame = useCallback(() => {
    actions.newGame()
    performHaptic("tap")
  }, [actions, performHaptic])

  const handleKeepPlaying = useCallback(() => {
    actions.keepPlaying()
    performHaptic("confirm")
  }, [actions, performHaptic])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return
      if (event.metaKey || event.altKey) return

      if (event.ctrlKey) {
        if (event.key.toLowerCase() === "z") {
          event.preventDefault()
          handleUndo()
        }
        return
      }

      const key = event.key
      if (key === "ArrowUp" || key === "w" || key === "W") {
        event.preventDefault()
        handleMove("up")
      } else if (key === "ArrowDown" || key === "s" || key === "S") {
        event.preventDefault()
        handleMove("down")
      } else if (key === "ArrowLeft" || key === "a" || key === "A") {
        event.preventDefault()
        handleMove("left")
      } else if (key === "ArrowRight" || key === "d" || key === "D") {
        event.preventDefault()
        handleMove("right")
      } else if (key === "z" || key === "Z" || key === "Backspace") {
        event.preventDefault()
        handleUndo()
      } else if (key === "r" || key === "R") {
        event.preventDefault()
        handleNewGame()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [handleMove, handleNewGame, handleUndo])

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (showWinOverlay || over) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    pointerOriginRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Ignore pointer capture errors on synthetic events.
    }
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const origin = pointerOriginRef.current
    if (!origin || origin.id !== event.pointerId) return
    pointerOriginRef.current = null

    const dx = event.clientX - origin.x
    const dy = event.clientY - origin.y
    const absX = Math.abs(dx)
    const absY = Math.abs(dy)
    if (Math.max(absX, absY) < SWIPE_THRESHOLD_PX) return

    if (absX >= absY) {
      handleMove(dx > 0 ? "right" : "left")
    } else {
      handleMove(dy > 0 ? "down" : "up")
    }
  }

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerOriginRef.current?.id === event.pointerId) {
      pointerOriginRef.current = null
    }
  }

  return (
    <section className="g2048-root">
      <header className="g2048-header">
        <div className="g2048-brand">
          <h2 className="g2048-heading">{t("game2048.title")}</h2>
          <p className="g2048-subtitle">{t("game2048.subtitle")}</p>
        </div>

        <div className="g2048-scores">
          <div className="g2048-score-box">
            <span className="g2048-score-label">{t("game2048.score")}</span>
            <span className="g2048-score-value">{score}</span>
            {lastScoreDelta > 0 ? (
              <span key={moveCount} className="g2048-score-delta" aria-hidden="true">
                +{lastScoreDelta}
              </span>
            ) : null}
          </div>
          <div className="g2048-score-box">
            <span className="g2048-score-label">{t("game2048.best")}</span>
            <span className="g2048-score-value">{bestScore}</span>
          </div>
        </div>
      </header>

      <div className="g2048-toolbar">
        <div className="g2048-actions">
          <Button type="button" variant="outline" size="sm" onClick={handleUndo} disabled={!canUndo}>
            {t("game2048.undo")}
          </Button>
          <Button type="button" size="sm" onClick={handleNewGame}>
            {t("game2048.newGame")}
          </Button>
        </div>
      </div>

      <div
        className="g2048-board-shell"
        role="application"
        aria-label={t("game2048.boardLabel")}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <div className="g2048-grid-bg" aria-hidden="true">
          {BOARD_CELLS.map((cell) => (
            <div key={cell} className="g2048-cell" />
          ))}
        </div>

        <div className="g2048-tile-layer">
          {tiles.map((tile) => {
            const tileClassName = [
              "g2048-tile",
              tile.isNew ? "g2048-tile-new" : "",
              tile.justMerged ? "g2048-tile-merged" : "",
            ]
              .filter(Boolean)
              .join(" ")

            return (
              <div key={tile.id} className="g2048-tile-slot" style={tilePositionStyle(tile)}>
                <div className={tileClassName} data-value={tileValueKey(tile.value)}>
                  {tile.value}
                </div>
              </div>
            )
          })}
        </div>

        {showWinOverlay ? (
          <div className="g2048-overlay" role="dialog" aria-live="polite">
            <h3 className="g2048-overlay-title">{t("game2048.wonTitle")}</h3>
            <p className="g2048-overlay-desc">{t("game2048.wonDescription")}</p>
            <div className="g2048-overlay-actions">
              <Button type="button" size="sm" onClick={handleKeepPlaying}>
                {t("game2048.keepPlaying")}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleNewGame}>
                {t("game2048.newGame")}
              </Button>
            </div>
          </div>
        ) : over ? (
          <div className="g2048-overlay" role="dialog" aria-live="polite">
            <h3 className="g2048-overlay-title">{t("game2048.overTitle")}</h3>
            <p className="g2048-overlay-desc">{t("game2048.overDescription")}</p>
            <div className="g2048-overlay-actions">
              {canUndo ? (
                <Button type="button" variant="outline" size="sm" onClick={handleUndo}>
                  {t("game2048.undo")}
                </Button>
              ) : null}
              <Button type="button" size="sm" onClick={handleNewGame}>
                {t("game2048.tryAgain")}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <p className="g2048-hint">{t("game2048.controlsHint")}</p>
    </section>
  )
}
