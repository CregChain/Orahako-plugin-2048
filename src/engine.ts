export const BOARD_SIZE = 4
export const WIN_VALUE = 2048
export const MAX_UNDO_HISTORY = 20

export type Direction = "up" | "down" | "left" | "right"

export interface Tile {
  readonly id: number
  readonly value: number
  readonly row: number
  readonly col: number
  readonly isNew?: boolean
  readonly justMerged?: boolean
}

export interface GameSnapshot {
  readonly tiles: readonly Tile[]
  readonly score: number
  readonly won: boolean
  readonly keepPlaying: boolean
  readonly over: boolean
}

export interface GameState extends GameSnapshot {
  readonly bestScore: number
  readonly nextTileId: number
  readonly moveCount: number
  readonly lastScoreDelta: number
  readonly history: readonly GameSnapshot[]
}

export interface MoveOutcome {
  readonly state: GameState
  readonly moved: boolean
  readonly merged: boolean
  readonly scoreDelta: number
  readonly justWon: boolean
  readonly justOver: boolean
}

function emptyCells(tiles: readonly Tile[]): Array<{ row: number; col: number }> {
  const occupied = new Set(tiles.map((tile) => tile.row * BOARD_SIZE + tile.col))
  const result: Array<{ row: number; col: number }> = []
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if (!occupied.has(row * BOARD_SIZE + col)) {
        result.push({ row, col })
      }
    }
  }
  return result
}

function pickIndex(length: number, random: () => number): number {
  const raw = random()
  const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999) : 0
  return Math.floor(clamped * length)
}

/** Spawns a single tile (90% chance of 2, 10% chance of 4) in a random empty cell. */
export function spawnTile(
  tiles: readonly Tile[],
  nextTileId: number,
  random: () => number = Math.random
): { tiles: Tile[]; nextTileId: number } {
  const available = emptyCells(tiles)
  if (available.length === 0) {
    return { tiles: [...tiles], nextTileId }
  }
  const slot = available[pickIndex(available.length, random)]!
  const value = random() < 0.9 ? 2 : 4
  const created: Tile = {
    id: nextTileId,
    value,
    row: slot.row,
    col: slot.col,
    isNew: true,
  }
  return {
    tiles: [...tiles, created],
    nextTileId: nextTileId + 1,
  }
}

/** Checks whether at least one valid move remains on the board. */
export function canMove(tiles: readonly Tile[]): boolean {
  if (tiles.length < BOARD_SIZE * BOARD_SIZE) return true

  const grid: number[][] = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => 0)
  )
  for (const tile of tiles) {
    const row = grid[tile.row]
    if (row) row[tile.col] = tile.value
  }

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const value = grid[r]?.[c] ?? 0
      if (value === 0) return true
      if (c + 1 < BOARD_SIZE && grid[r]?.[c + 1] === value) return true
      if (r + 1 < BOARD_SIZE && grid[r + 1]?.[c] === value) return true
    }
  }
  return false
}

/** Creates a fresh 2048 game with two starting tiles while preserving `bestScore`. */
export function createInitialGameState(
  bestScore = 0,
  random: () => number = Math.random
): GameState {
  const first = spawnTile([], 1, random)
  const second = spawnTile(first.tiles, first.nextTileId, random)
  const safeBest = Number.isFinite(bestScore) && bestScore > 0 ? Math.floor(bestScore) : 0
  return {
    tiles: second.tiles,
    score: 0,
    bestScore: safeBest,
    won: false,
    keepPlaying: false,
    over: false,
    nextTileId: second.nextTileId,
    moveCount: 0,
    lastScoreDelta: 0,
    history: [],
  }
}

function stripTransientFlags(tiles: readonly Tile[]): Tile[] {
  return tiles.map(({ id, value, row, col }) => ({ id, value, row, col }))
}

function toSnapshot(state: GameState): GameSnapshot {
  return {
    tiles: stripTransientFlags(state.tiles),
    score: state.score,
    won: state.won,
    keepPlaying: state.keepPlaying,
    over: state.over,
  }
}

interface LineEntry {
  readonly row: number
  readonly col: number
}

function getLineCoordinates(direction: Direction, lineIndex: number): LineEntry[] {
  const coords: LineEntry[] = []
  for (let i = 0; i < BOARD_SIZE; i += 1) {
    if (direction === "left") coords.push({ row: lineIndex, col: i })
    else if (direction === "right") coords.push({ row: lineIndex, col: BOARD_SIZE - 1 - i })
    else if (direction === "up") coords.push({ row: i, col: lineIndex })
    else coords.push({ row: BOARD_SIZE - 1 - i, col: lineIndex })
  }
  return coords
}

/**
 * Applies a single 2048 move in `direction`.
 *
 * Tiles slide as far as possible and equal adjacent tiles merge at most once per
 * move. If at least one tile moved or merged, one new tile is spawned and the
 * previous board is pushed onto the undo history stack.
 */
export function applyMove(
  state: GameState,
  direction: Direction,
  random: () => number = Math.random
): MoveOutcome {
  if (state.over || (state.won && !state.keepPlaying)) {
    return {
      state,
      moved: false,
      merged: false,
      scoreDelta: 0,
      justWon: false,
      justOver: false,
    }
  }

  const byCell = new Map<number, Tile>()
  for (const tile of state.tiles) {
    byCell.set(tile.row * BOARD_SIZE + tile.col, tile)
  }

  const nextTiles: Tile[] = []
  let nextTileId = state.nextTileId
  let moved = false
  let merged = false
  let scoreDelta = 0
  let reachedWin = false

  for (let line = 0; line < BOARD_SIZE; line += 1) {
    const coords = getLineCoordinates(direction, line)
    const present: Tile[] = []
    for (const pos of coords) {
      const tile = byCell.get(pos.row * BOARD_SIZE + pos.col)
      if (tile) present.push(tile)
    }

    let targetIndex = 0
    for (let i = 0; i < present.length; i += 1) {
      const current = present[i]!
      const next = present[i + 1]
      const dest = coords[targetIndex]!

      if (next && current.value === next.value) {
        const mergedValue = current.value * 2
        scoreDelta += mergedValue
        merged = true
        moved = true
        if (mergedValue >= WIN_VALUE) reachedWin = true

        nextTiles.push({
          id: nextTileId,
          value: mergedValue,
          row: dest.row,
          col: dest.col,
          justMerged: true,
        })
        nextTileId += 1
        i += 1
      } else {
        if (current.row !== dest.row || current.col !== dest.col) {
          moved = true
        }
        nextTiles.push({
          id: current.id,
          value: current.value,
          row: dest.row,
          col: dest.col,
        })
      }
      targetIndex += 1
    }
  }

  if (!moved) {
    return {
      state,
      moved: false,
      merged: false,
      scoreDelta: 0,
      justWon: false,
      justOver: false,
    }
  }

  const spawned = spawnTile(nextTiles, nextTileId, random)
  const nextScore = state.score + scoreDelta
  const nextBestScore = Math.max(state.bestScore, nextScore)
  const nextWon = state.won || reachedWin
  const justWon = !state.won && reachedWin
  const nextOver = !canMove(spawned.tiles)
  const justOver = !state.over && nextOver

  const nextHistory = [...state.history, toSnapshot(state)].slice(-MAX_UNDO_HISTORY)

  return {
    state: {
      tiles: spawned.tiles,
      score: nextScore,
      bestScore: nextBestScore,
      won: nextWon,
      keepPlaying: state.keepPlaying,
      over: nextOver,
      nextTileId: spawned.nextTileId,
      moveCount: state.moveCount + 1,
      lastScoreDelta: scoreDelta,
      history: nextHistory,
    },
    moved: true,
    merged,
    scoreDelta,
    justWon,
    justOver,
  }
}

/** Restores the previous snapshot from the undo history, preserving `bestScore`. */
export function undoMove(state: GameState): GameState {
  if (state.history.length === 0) return state
  const previous = state.history[state.history.length - 1]!
  return {
    ...state,
    tiles: stripTransientFlags(previous.tiles),
    score: previous.score,
    won: previous.won,
    keepPlaying: previous.keepPlaying,
    over: previous.over,
    lastScoreDelta: 0,
    history: state.history.slice(0, -1),
  }
}

/** Dismisses the 2048 win overlay so the player can continue into endless mode. */
export function continueAfterWin(state: GameState): GameState {
  if (!state.won || state.keepPlaying) return state
  return {
    ...state,
    keepPlaying: true,
  }
}

function isValidTile(value: unknown): value is Tile {
  if (!value || typeof value !== "object") return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.id === "number" &&
    Number.isSafeInteger(candidate.id) &&
    candidate.id > 0 &&
    typeof candidate.value === "number" &&
    Number.isSafeInteger(candidate.value) &&
    candidate.value >= 2 &&
    typeof candidate.row === "number" &&
    Number.isInteger(candidate.row) &&
    candidate.row >= 0 &&
    candidate.row < BOARD_SIZE &&
    typeof candidate.col === "number" &&
    Number.isInteger(candidate.col) &&
    candidate.col >= 0 &&
    candidate.col < BOARD_SIZE
  )
}

/** Validates persisted state loaded from storage and falls back safely if corrupt. */
export function sanitizePersistedState(
  raw: unknown,
  random: () => number = Math.random
): GameState {
  if (!raw || typeof raw !== "object") {
    return createInitialGameState(0, random)
  }
  const obj = raw as Record<string, unknown>
  const bestScore =
    typeof obj.bestScore === "number" && Number.isFinite(obj.bestScore) && obj.bestScore >= 0
      ? Math.floor(obj.bestScore)
      : 0

  if (!Array.isArray(obj.tiles) || obj.tiles.length === 0 || !obj.tiles.every(isValidTile)) {
    return createInitialGameState(bestScore, random)
  }

  const occupied = new Set<number>()
  const cleanTiles: Tile[] = []
  let maxId = 0
  for (const tile of obj.tiles) {
    const key = tile.row * BOARD_SIZE + tile.col
    if (occupied.has(key)) return createInitialGameState(bestScore, random)
    occupied.add(key)
    maxId = Math.max(maxId, tile.id)
    cleanTiles.push({ id: tile.id, value: tile.value, row: tile.row, col: tile.col })
  }

  const score =
    typeof obj.score === "number" && Number.isFinite(obj.score) && obj.score >= 0
      ? Math.floor(obj.score)
      : 0
  const nextTileId =
    typeof obj.nextTileId === "number" && Number.isSafeInteger(obj.nextTileId)
      ? Math.max(obj.nextTileId, maxId + 1)
      : maxId + 1

  return {
    tiles: cleanTiles,
    score,
    bestScore: Math.max(bestScore, score),
    won: obj.won === true,
    keepPlaying: obj.keepPlaying === true,
    over: !canMove(cleanTiles),
    nextTileId,
    moveCount:
      typeof obj.moveCount === "number" && Number.isFinite(obj.moveCount) && obj.moveCount >= 0
        ? Math.floor(obj.moveCount)
        : 0,
    lastScoreDelta: 0,
    history: [],
  }
}
