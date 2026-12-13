import { definePlugin, validatePluginManifest, type HapticEffect } from "@orahako/sdk"
import manifest from "../manifest.json"
import { game2048Dictionary } from "./dictionary"
import { Game2048Page } from "./page"
import { game2048Store } from "./store"
import "./style.css"

function Grid2048Icon({ className }: { readonly className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  )
}

export default definePlugin({
  manifest: validatePluginManifest(manifest),
  inject: ["ui", "i18n", "storage"] as const,
  optionalInject: ["haptics"] as const,
  apply(ctx) {
    const store = game2048Store.create(ctx.storage)
    const unregisterI18n = ctx.i18n.register(game2048Dictionary)
    const unregisterPage = ctx.ui.registerPage(
      {
        id: "index",
        route: "game-2048",
        title: "2048",
        titleKey: "game2048.title",
        requiresProvider: false,
        mobileHeader: "compact",
        dictionary: game2048Dictionary,
        store,
        inject: () => ({
          performHaptic: (effect: HapticEffect) => ctx.haptics?.perform(effect),
        }),
      },
      Game2048Page
    )
    const unregisterNav = ctx.ui.registerNavigation({
      id: "game-2048",
      title: "2048",
      titleKey: "game2048.title",
      page: "index",
      icon: Grid2048Icon,
      group: "plugins",
    })

    ctx.effect(() => () => {
      unregisterNav()
      unregisterPage()
      unregisterI18n()
      store.dispose()
    })
  },
})
