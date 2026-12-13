import assert from "node:assert/strict"
import test from "node:test"
import {
  applyMove,
  BOARD_SIZE,
  canMove,
  continueAfterWin,
  createInitialGameState,
  sanitizePersistedState,
  undoMove,
  type GameState,
  type Tile,
} from "../src/engine.ts"

function stateWithTiles(tiles: Tile[], extra: Partial<GameState> = {}): GameState {
  const maxId = tiles.reduce((max, tile) => Math.max(max, tile.id), 0)
  return {
    tiles,
    score: 0,
    bestScore: 0,
    won: false,
    keepPlaying: false,
    over: false,
    nextTileId: maxId + 1,
    moveCount: 0,
    lastScoreDelta: 0,
    history: [],
    ...extra,
  }
}

function toMatrix(tiles: readonly Tile[]): number[][] {
  const grid = Array.from({ length: BOARD_SIZE }, () => Array.from({ length: BOARD_SIZE }, () => 0))
  for (const tile of tiles) {
    grid[tile.row]![tile.col] = tile.value
  }
  return grid
}

test("createInitialGameState spawns exactly two valid tiles and preserves bestScore", () => {
  const state = createInitialGameState(4096)
  assert.equal(state.tiles.length, 2)
  assert.equal(state.score, 0)
  assert.equal(state.bestScore, 4096)
  assert.equal(state.won, false)
  assert.equal(state.over, false)

  const positions = new Set(state.tiles.map((t) => `${t.row},${t.col}`))
  assert.equal(positions.size, 2)
  for (const tile of state.tiles) {
    assert.ok(tile.value === 2 || tile.value === 4)
  }
})

test("applyMove enforces single-merge-per-move rule across [2,2,4,0] and [2,2,2,2]", () => {
  const s1 = stateWithTiles([
    { id: 1, value: 2, row: 0, col: 0 },
    { id: 2, value: 2, row: 0, col: 1 },
    { id: 3, value: 4, row: 0, col: 2 },
    { id: 4, value: 2, row: 1, col: 0 },
    { id: 5, value: 2, row: 1, col: 1 },
    { id: 6, value: 2, row: 1, col: 2 },
    { id: 7, value: 2, row: 1, col: 3 },
  ])

  // Deterministic spawn: puts new tile at first empty cell with value 2
  const outcome = applyMove(s1, "left", () => 0)
  assert.equal(outcome.moved, true)
  assert.equal(outcome.merged, true)
  assert.equal(outcome.scoreDelta, 12) // 4 + 4 + 4
  assert.equal(outcome.state.score, 12)
  assert.equal(outcome.state.bestScore, 12)

  const matrix = toMatrix(outcome.state.tiles)
  // Row 0 had [2,2,4,0] -> [4,4,0,0], plus spawned 2 at first empty cell (0,2)
  assert.deepEqual(matrix[0], [4, 4, 2, 0])
  // Row 1 had [2,2,2,2] -> [4,4,0,0]
  assert.deepEqual(matrix[1], [4, 4, 0, 0])
})

test("applyMove works in all four directions (right, up, down)", () => {
  const base = stateWithTiles([
    { id: 1, value: 4, row: 0, col: 0 },
    { id: 2, value: 4, row: 0, col: 2 },
  ])
  const right = applyMove(base, "right", () => 0)
  assert.equal(right.moved, true)
  assert.equal(right.scoreDelta, 8)
  const rightRow0 = toMatrix(right.state.tiles)[0]!
  assert.equal(rightRow0[3], 8)

  const colState = stateWithTiles([
    { id: 1, value: 8, row: 0, col: 1 },
    { id: 2, value: 8, row: 3, col: 1 },
  ])
  const down = applyMove(colState, "down", () => 0)
  assert.equal(down.moved, true)
  assert.equal(down.scoreDelta, 16)
  assert.equal(toMatrix(down.state.tiles)[3]![1], 16)

  const up = applyMove(colState, "up", () => 0)
  assert.equal(up.moved, true)
  assert.equal(up.scoreDelta, 16)
  assert.equal(toMatrix(up.state.tiles)[0]![1], 16)
})

test("no-op move does not spawn tiles, change score, or push undo history", () => {
  const state = stateWithTiles([
    { id: 1, value: 2, row: 0, col: 0 },
    { id: 2, value: 4, row: 0, col: 1 },
  ])
  const outcome = applyMove(state, "left", () => 0)
  assert.equal(outcome.moved, false)
  assert.equal(outcome.state, state)
  assert.equal(outcome.state.history.length, 0)
})

test("reaching 2048 sets won=true and continueAfterWin allows endless play", () => {
  const state = stateWithTiles([
    { id: 1, value: 1024, row: 0, col: 0 },
    { id: 2, value: 1024, row: 0, col: 1 },
  ])
  const winMove = applyMove(state, "left", () => 0)
  assert.equal(winMove.justWon, true)
  assert.equal(winMove.state.won, true)
  assert.equal(winMove.state.keepPlaying, false)

  // Moves are paused while win overlay is showing
  const blocked = applyMove(winMove.state, "down", () => 0)
  assert.equal(blocked.moved, false)

  // Continuing allows further moves
  const continued = continueAfterWin(winMove.state)
  assert.equal(continued.keepPlaying, true)
  const resumed = applyMove(continued, "down", () => 0)
  assert.equal(resumed.moved, true)
})

test("canMove detects game over accurately", () => {
  const stuckTiles: Tile[] = []
  let id = 1
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      stuckTiles.push({ id: id++, value: (r + c) % 2 === 0 ? 2 : 4, row: r, col: c })
    }
  }
  assert.equal(canMove(stuckTiles), false)

  const mergeableTiles = stuckTiles.map((t) =>
    t.row === 3 && t.col === 3 ? { ...t, value: 4 } : t
  )
  assert.equal(canMove(mergeableTiles), true)
})

test("undoMove restores previous tiles and score while preserving bestScore", () => {
  const start = stateWithTiles(
    [
      { id: 1, value: 8, row: 0, col: 0 },
      { id: 2, value: 8, row: 0, col: 1 },
    ],
    { bestScore: 10 }
  )
  const moved = applyMove(start, "left", () => 0)
  assert.equal(moved.state.score, 16)
  assert.equal(moved.state.bestScore, 16)
  assert.equal(moved.state.history.length, 1)

  const undone = undoMove(moved.state)
  assert.equal(undone.score, 0)
  assert.equal(undone.bestScore, 16)
  assert.equal(undone.tiles.length, 2)
  assert.equal(undone.history.length, 0)
})

test("sanitizePersistedState recovers gracefully from corrupt storage", () => {
  const fallback = sanitizePersistedState({ tiles: "broken", bestScore: 256 }, () => 0)
  assert.equal(fallback.tiles.length, 2)
  assert.equal(fallback.bestScore, 256)

  const valid = sanitizePersistedState({
    tiles: [
      { id: 5, value: 64, row: 2, col: 3 },
      { id: 6, value: 128, row: 1, col: 0 },
    ],
    score: 512,
    bestScore: 1024,
    won: false,
    keepPlaying: false,
    nextTileId: 10,
    moveCount: 25,
  })
  assert.equal(valid.tiles.length, 2)
  assert.equal(valid.score, 512)
  assert.equal(valid.bestScore, 1024)
  assert.equal(valid.nextTileId, 10)
})
