import { defineDictionary } from "@orahako/sdk"

export const game2048Dictionary = defineDictionary({
  zh: {
    game2048: {
      title: "2048",
      subtitle: "合并相同数字，合成 2048 方块",
      score: "当前得分",
      best: "最高纪录",
      undo: "撤回",
      newGame: "新游戏",
      keepPlaying: "继续挑战",
      tryAgain: "再来一局",
      wonTitle: "恭喜达成 2048！",
      wonDescription: "可以继续向 4096 发起冲击，或开启新对局。",
      overTitle: "游戏结束",
      overDescription: "已无可用移动，可撤回一步或重新开始。",
      controlsHint: "滑动棋盘或使用方向键 / WASD 移动，Z 撤回",
      boardLabel: "2048 游戏棋盘",
    },
  },
  en: {
    game2048: {
      title: "2048",
      subtitle: "Join matching tiles to reach 2048",
      score: "Score",
      best: "Best",
      undo: "Undo",
      newGame: "New Game",
      keepPlaying: "Keep Playing",
      tryAgain: "Try Again",
      wonTitle: "You reached 2048!",
      wonDescription: "Keep going for a higher tile or start a fresh board.",
      overTitle: "Game Over",
      overDescription: "No moves left. Undo a step or start a new game.",
      controlsHint: "Swipe the board or use Arrow / WASD keys, Z to undo",
      boardLabel: "2048 game board",
    },
  },
})

export type Game2048Dictionary = typeof game2048Dictionary
