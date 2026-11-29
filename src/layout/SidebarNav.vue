<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from "vue"
import { useI18n } from "vue-i18n"
import { useRouter } from "vue-router"
import { useAuthStore } from "@/stores/auth"
import { useThemeStore, type ThemePreference } from "@/stores/theme"
import { researchSection, researchSymbol } from "@/utils/research"

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const theme = useThemeStore()

const displayName = computed(() => auth.user?.email ?? "")

// auth.logout() ends the Pocket-ID session via a top-level navigation, so
// there is nothing to push afterwards.
async function handleLogout() {
  await auth.logout()
}

const STORAGE_KEY = "sidebar-collapsed"

// On mobile (<768px) the sidebar starts as an overlay (not collapsed, but hidden)
// On desktop it can be collapsed to icon-only mode
const isCollapsed = ref(localStorage.getItem(STORAGE_KEY) === "true")
const isMobileOpen = ref(false)

function toggleSidebar() {
  if (window.innerWidth < 768) {
    isMobileOpen.value = !isMobileOpen.value
  } else {
    isCollapsed.value = !isCollapsed.value
    localStorage.setItem(STORAGE_KEY, String(isCollapsed.value))
  }
}

function closeMobile() {
  isMobileOpen.value = false
}

// Close mobile menu on route change
router.afterEach(() => {
  isMobileOpen.value = false
})

// Close mobile menu on Escape
function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") isMobileOpen.value = false
}
onMounted(() => window.addEventListener("keydown", onKeydown))
onUnmounted(() => window.removeEventListener("keydown", onKeydown))

const items = computed(() => [
  {
    label: t("shell.nav.portfolios"),
    sublabel: t("shell.nav.watchlists"),
    // §84 — the section's landing tab is Accounts balance, so the sidebar item
    // opens that, not the Portfolios grid. The grid stays one click away on the
    // tab strip.
    to: { name: "accounts-balance" },
    icon: "briefcase",
  },
  {
    label: t("shell.nav.research"),
    to: { name: "research-overview", params: { symbol: researchSymbol("AAPL") } },
    icon: "search",
    // §294 — Research is a group with two real children. General information
    // keeps the existing tabs; Dividends opens the new stock card's snapshot.
    children: [
      {
        label: t("shell.nav.researchGeneral"),
        to: { name: "research-overview", params: { symbol: researchSymbol("AAPL") } },
        icon: "document",
        section: "general",
      },
      {
        label: t("shell.nav.researchDividends"),
        to: { name: "research-div-snapshot", params: { symbol: researchSymbol("AAPL") } },
        icon: "list",
        section: "dividends",
      },
    ],
  },
  {
    label: t("shell.nav.charting"),
    to: "/en/charting",
    icon: "chart",
  },
])

function isActive(item: { to: unknown; label: string }): boolean {
  if (typeof item.to === "string") {
    return router.currentRoute.value.path.startsWith(item.to)
  }
  const name = (item.to as { name: string }).name
  // Portfolios tab should also be active on portfolio-* sub-routes
  if (name === "accounts-balance") {
    const currentName = router.currentRoute.value.name as string | undefined
    return (
      // §84 — `accounts-balance` is the `/` landing page and the first tab, so
      // without this the item goes dark on the page the user lands on.
      currentName === "accounts-balance" ||
      currentName === "investments" ||
      currentName === "transactions" ||
      currentName === "transactions-cash" ||
      currentName === "watchlist" ||
      (currentName?.startsWith("portfolio-") ?? false)
    )
  }
  if (name === "research-overview") {
    return (router.currentRoute.value.name as string | undefined)?.startsWith("research-") ?? false
  }
  return router.currentRoute.value.name === name
}

// §294 — the Research group is active on any research-* route; its two children
// light up by subsection. `research-dividends` (general history) does not match
// the `research-div-` prefix, so it stays under General information.
function isResearchActive(): boolean {
  return (router.currentRoute.value.name as string | undefined)?.startsWith("research-") ?? false
}

function childActive(child: { section: string }): boolean {
  if (!isResearchActive()) return false
  return researchSection(router.currentRoute.value.name as string | undefined) === child.section
}

const isAdminActive = computed(() => router.currentRoute.value.path.startsWith("/en/admin"))

const themeOpen = ref(false)
const themeOptions = computed<{ value: ThemePreference; label: string; icon: string }[]>(() => [
  { value: "light", label: t("shell.themeOptions.light"), icon: "sun" },
  { value: "dark", label: t("shell.themeOptions.dark"), icon: "moon" },
  { value: "system", label: t("shell.themeOptions.system"), icon: "monitor" },
])

const themeLabel = computed(() => themeOptions.value.find((o) => o.value === theme.preference)?.label ?? t("shell.themeOptions.light"))

function selectTheme(value: ThemePreference) {
  theme.setPreference(value)
  themeOpen.value = false
}
</script>

<template>
  <!-- Mobile hamburger button (only visible on mobile) -->
  <button
    type="button"
    class="fixed left-4 top-4 z-50 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-muted shadow-card transition-colors hover:bg-surface-2 hover:text-text md:hidden"
    :aria-label="t('shell.toggleMenu')"
    @click="toggleSidebar"
  >
    <svg v-if="!isMobileOpen" class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
    <svg v-else class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  </button>

  <!-- Mobile backdrop -->
  <Transition name="fade">
    <div
      v-if="isMobileOpen"
      class="fixed inset-0 z-40 bg-black/40 md:hidden"
      aria-hidden="true"
      @click="closeMobile"
    />
  </Transition>

  <!-- Sidebar -->
  <Transition name="slide">
    <aside
      v-show="isMobileOpen || true"
      :class="[
        // Base — surface, hairline border, elevation-free shell
        'flex shrink-0 flex-col border-r border-border bg-surface text-text',
        // Mobile: fixed overlay drawer
        'fixed inset-y-0 left-0 z-40 md:relative md:inset-auto md:z-auto',
        // Width: collapsed = icon-only (w-16), expanded = w-56
        isCollapsed ? 'w-16' : 'w-56',
        // Mobile: hide when closed
        isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        'transition-[width,transform] duration-200 ease-in-out',
      ]"
    >
      <!-- Eyebrow + logo + collapse toggle -->
      <div class="border-b border-border">
        <p v-if="!isCollapsed" class="px-4 pt-3 text-[10px] font-mono uppercase tracking-[0.2em] text-muted">{{ t("shell.workspace") }}</p>
        <div class="flex items-center px-4 py-3" :class="isCollapsed ? 'justify-center px-2 py-3' : 'justify-between'">
          <!-- App logo -->
          <router-link to="/en/investments/accounts-balance" class="flex min-w-0 items-center gap-2" :title="isCollapsed ? t('shell.portfoliost') : undefined">
            <img src="/favicon.svg" :alt="t('shell.portfoliost')" class="h-7 w-7 shrink-0" />
            <span v-if="!isCollapsed" class="truncate text-base font-semibold tracking-tight text-text">{{ t("shell.portfoliost") }}</span>
          </router-link>

          <!-- Collapse toggle (desktop only) -->
          <button
            type="button"
            class="ml-auto hidden shrink-0 rounded-md p-1 text-muted transition-colors hover:bg-surface-2 hover:text-text md:flex"
            :aria-label="isCollapsed ? t('shell.expandMenu') : t('shell.collapseMenu')"
            @click="toggleSidebar"
          >
            <svg class="h-4 w-4 transition-transform duration-200" :class="isCollapsed ? 'rotate-180' : ''" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Main nav -->
      <nav :aria-label="t('shell.mainNavigation')" class="flex-1 space-y-1 overflow-y-auto px-2 py-3">
        <template v-for="item in items" :key="item.label">
        <router-link
          :to="item.to"
          class="flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium transition-colors"
          :class="[
            isActive(item)
              ? 'bg-accent-soft text-accent-text'
              : 'text-muted hover:bg-surface-2 hover:text-text',
            isCollapsed ? 'justify-center' : '',
          ]"
          :title="isCollapsed ? item.label : undefined"
        >
          <!-- Briefcase icon (Portfolios) -->
          <svg v-if="item.icon === 'briefcase'" class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="7" width="20" height="14" rx="2" />
            <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
            <line x1="12" y1="12" x2="12" y2="12" />
            <path d="M2 12h20" />
          </svg>
          <!-- Search/magnifying glass icon (Research) -->
          <svg v-else-if="item.icon === 'search'" class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <!-- Line chart icon (Charting) -->
          <svg v-else-if="item.icon === 'chart'" class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
          </svg>

          <span v-if="!isCollapsed" class="min-w-0 truncate">
            {{ item.label }}
            <span v-if="item.sublabel" class="ml-1 text-xs font-normal text-muted">/ {{ item.sublabel }}</span>
          </span>
        </router-link>

        <!-- §294 — Research subsection children, shown while Research is active -->
        <div
          v-if="item.children && isResearchActive()"
          class="space-y-1"
          :class="isCollapsed ? '' : 'ml-4 border-l border-border pl-2'"
        >
          <router-link
            v-for="child in item.children"
            :key="child.label"
            :to="child.to"
            class="flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium transition-colors"
            :class="[
              childActive(child)
                ? 'bg-accent-soft text-accent-text'
                : 'text-muted hover:bg-surface-2 hover:text-text',
              isCollapsed ? 'justify-center' : '',
            ]"
            :title="isCollapsed ? child.label : undefined"
          >
            <svg v-if="child.icon === 'document'" class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
            <svg v-else class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="8" y1="6" x2="21" y2="6" />
              <line x1="8" y1="12" x2="21" y2="12" />
              <line x1="8" y1="18" x2="21" y2="18" />
              <circle cx="3.5" cy="6" r="1.5" />
              <circle cx="3.5" cy="12" r="1.5" />
              <circle cx="3.5" cy="18" r="1.5" />
            </svg>
            <span v-if="!isCollapsed" class="min-w-0 truncate">{{ child.label }}</span>
          </router-link>
        </div>
        </template>

        <!-- Admin link -->
        <router-link
          v-if="auth.isAdmin"
          to="/en/admin"
          class="flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium transition-colors"
          :class="[
            isAdminActive
              ? 'bg-accent-soft text-accent-text'
              : 'text-muted hover:bg-surface-2 hover:text-text',
            isCollapsed ? 'justify-center' : '',
          ]"
          :title="isCollapsed ? t('shell.admin') : undefined"
        >
          <svg class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span v-if="!isCollapsed">{{ t("shell.admin") }}</span>
        </router-link>
      </nav>

      <!-- Bottom section -->
      <div class="space-y-1 border-t border-border p-2">
        <p v-if="!isCollapsed" class="px-3 pb-1 pt-2 text-[10px] font-mono uppercase tracking-[0.2em] text-muted">{{ t("shell.account") }}</p>

        <!-- Theme picker -->
        <div class="relative">
          <button
            type="button"
            class="w-full rounded-lg text-left text-sm font-medium transition-colors"
            :class="[
              'flex items-center gap-2 px-2 py-2',
              isCollapsed ? 'justify-center' : 'justify-between',
              themeOpen ? 'bg-accent-soft text-accent-text' : 'text-muted hover:bg-surface-2 hover:text-text',
            ]"
            aria-haspopup="listbox"
            :aria-expanded="themeOpen"
            :title="isCollapsed ? `${t('shell.theme')}: ${themeLabel}` : undefined"
            @click="themeOpen = !themeOpen"
          >
            <span class="flex items-center gap-2">
              <!-- Moon icon -->
              <svg v-if="theme.isDark" class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
              <!-- Sun icon -->
              <svg v-else class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
              </svg>
              <span v-if="!isCollapsed">{{ t("shell.theme") }}</span>
            </span>
            <span v-if="!isCollapsed" class="flex items-center gap-1 text-xs font-normal text-muted">
              {{ themeLabel }}
              <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </button>

          <div
            v-if="themeOpen"
            role="listbox"
            :aria-label="t('shell.theme')"
            class="absolute bottom-full left-0 z-50 mb-1 rounded-xl border border-border bg-surface p-1 shadow-card"
            :class="isCollapsed ? 'w-36' : 'right-0'"
          >
            <button
              v-for="opt in themeOptions"
              :key="opt.value"
              type="button"
              role="option"
              :aria-selected="theme.preference === opt.value"
              class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors"
              :class="theme.preference === opt.value ? 'bg-accent-soft text-accent-text' : 'text-muted hover:bg-surface-2 hover:text-text'"
              @click="selectTheme(opt.value)"
            >
              <svg v-if="opt.icon === 'sun'" class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
              </svg>
              <svg v-else-if="opt.icon === 'moon'" class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
              <svg v-else class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="2" y="3" width="20" height="14" rx="2" />
                <path d="M8 21h8m-4-4v4" />
              </svg>
              {{ opt.label }}
            </button>
          </div>
        </div>

        <!-- Logout -->
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text"
          :class="isCollapsed ? 'justify-center' : 'justify-start'"
          :title="isCollapsed ? t('shell.logout') : undefined"
          @click="handleLogout"
        >
          <svg class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          <span v-if="!isCollapsed">{{ t("shell.logout") }}</span>
        </button>

        <!-- Settings -->
        <router-link
          to="/en/settings/profile"
          class="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text"
          :class="isCollapsed ? 'justify-center' : 'justify-start'"
          :title="isCollapsed ? t('shell.settings') : undefined"
        >
          <svg class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span v-if="!isCollapsed">{{ t("shell.settings") }}</span>
        </router-link>

        <!-- User email -->
        <div v-if="!isCollapsed" class="px-3 pb-1 pt-2 text-xs text-muted truncate">{{ displayName }}</div>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.slide-enter-active,
.slide-leave-active {
  transition: transform 0.2s ease;
}
.slide-enter-from,
.slide-leave-to {
  transform: translateX(-100%);
}
</style>
