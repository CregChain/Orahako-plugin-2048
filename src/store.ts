import { defineStore } from "@orahako/sdk"
import {
  applyMove,
  continueAfterWin,
  createInitialGameState,
  sanitizePersistedState,
  undoMove,
  type Direction,
  type GameState,
  type MoveOutcome,
} from "./engine"

export const game2048Store = defineStore({
  init: (): GameState => createInitialGameState(),
  persist: {
    key: "state",
    mode: "local",
    version: 1,
    migrate: (persisted) => sanitizePersistedState(persisted),
  },
  actions: {
    move({ get, set }, direction: Direction): MoveOutcome {
      const outcome = applyMove(get(), direction)
      if (outcome.moved) {
        set(outcome.state)
      }
      return outcome
    },
    undo({ get, set }): boolean {
      const current = get()
      if (current.history.length === 0) return false
      set(undoMove(current))
      return true
    },
    newGame({ get, set }): void {
      set(createInitialGameState(get().bestScore))
    },
    keepPlaying({ get, set }): void {
      set(continueAfterWin(get()))
    },
  },
})

export type Game2048StoreInstance = ReturnType<typeof game2048Store.create>
