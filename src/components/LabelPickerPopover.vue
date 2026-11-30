<script setup lang="ts">
import { useI18n } from "vue-i18n"
import { nextTick, onBeforeUnmount, ref, watch } from "vue"
import { storeToRefs } from "pinia"
import { useLabelsStore } from "@/stores/labels"
import { labelColors, labelPaletteHexes } from "@/utils/labelColors"
import {
  computePopoverPosition,
  ESTIMATED_PANEL,
  type TriggerRect,
} from "@/utils/popoverPosition"
import {
  setPositionLabels,
  setTransactionLabels,
  setCashTransactionLabels,
} from "@/api/labels"
import { setItemLabels } from "@/api/watchlists"
import type { Label } from "@/api/labels"

export type EntityKind = "position" | "transaction" | "cash-transaction" | "watchlist-item"

const props = defineProps<{
  open: boolean
  entityId: string
  entityKind: EntityKind
  currentLabels: Label[]
  portfolioId?: string
  /** Watchlist id, required when entityKind is "watchlist-item". */
  watchlistId?: string
  /** Rect of the clicked trigger, captured at click time (§57.1). */
  trigger: TriggerRect | null
}>()
const emit = defineEmits<{ close: []; saved: [labels: Label[]] }>()

const store = useLabelsStore()
const { labels: allLabels } = storeToRefs(store)
const selectedIds = ref<Set<string>>(new Set())
const busy = ref(false)
const error = ref<string | null>(null)
const showNewForm = ref(false)
const newName = ref("")
const newColor = ref(labelPaletteHexes[0])
const panelEl = ref<HTMLElement | null>(null)
const position = ref<{ top: number; left: number }>({ top: 0, left: 0 })

// ── Placement ─────────────────────────────────────────────────────────────

function panelSize() {
  const el = panelEl.value
  if (!el) return ESTIMATED_PANEL
  return {
    width: el.offsetWidth || ESTIMATED_PANEL.width,
    height: el.offsetHeight || ESTIMATED_PANEL.height,
  }
}

function reposition() {
  if (!props.open || !props.trigger) return
  position.value = computePopoverPosition(props.trigger, panelSize(), {
    width: window.innerWidth,
    height: window.innerHeight,
  })
}

function onPointerDown(e: PointerEvent) {
  if (!props.open) return
  const el = panelEl.value
  const target = e.target as Node | null
  if (el && target && el.contains(target)) return
  emit("close")
}

function onKeydown(e: KeyboardEvent) {
  if (props.open && e.key === "Escape") emit("close")
}

function addListeners() {
  document.addEventListener("pointerdown", onPointerDown)
  document.addEventListener("keydown", onKeydown)
  window.addEventListener("scroll", reposition, true)
  window.addEventListener("resize", reposition)
}

function removeListeners() {
  document.removeEventListener("pointerdown", onPointerDown)
  document.removeEventListener("keydown", onKeydown)
  window.removeEventListener("scroll", reposition, true)
  window.removeEventListener("resize", reposition)
}

watch(
  () => props.open,
  async (v) => {
    if (!v) {
      removeListeners()
      return
    }
    selectedIds.value = new Set(props.currentLabels.map((l) => l.id))
    error.value = null
    showNewForm.value = false
    newName.value = ""
    newColor.value = labelPaletteHexes[0]
    void store.fetchLabels().catch(() => {})
    addListeners()
    reposition()
    await nextTick()
    reposition()
  },
  { immediate: true },
)

onBeforeUnmount(removeListeners)

function toggle(id: string) {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}

function swatchStyle(hex: string, selected: boolean) {
  const c = labelColors(hex)
  return {
    backgroundColor: c.bg,
    color: c.text,
    boxShadow: selected ? `0 0 0 2px ${c.text}` : "none",
  }
}

async function save() {
  busy.value = true
  error.value = null
  try {
    const ids = [...selectedIds.value]
    let saved: Label[]
    switch (props.entityKind) {
      case "position":
        saved = await setPositionLabels(props.entityId, ids)
        break
      case "transaction":
        if (!props.portfolioId) throw new Error("Missing portfolioId")
        saved = await setTransactionLabels(props.portfolioId, props.entityId, ids)
        break
      case "cash-transaction":
        await setCashTransactionLabels(props.entityId, { labelIds: ids })
        saved = store.labels.filter((l) => ids.includes(l.id))
        break
      case "watchlist-item":
        if (!props.watchlistId) throw new Error("Missing watchlistId")
        {
          const updated = await setItemLabels(props.watchlistId, props.entityId, ids)
          saved = updated.items?.find((i) => i.symbol === props.entityId)?.labels ?? []
        }
        break
    }
    emit("saved", saved)
    emit("close")
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("labels.saveError")
  } finally {
    busy.value = false
  }
}

async function createAndToggle() {
  if (!newName.value.trim()) return
  busy.value = true
  error.value = null
  try {
    const created = await store.addLabel({ name: newName.value.trim(), color: newColor.value })
    selectedIds.value = new Set([...selectedIds.value, created.id])
    showNewForm.value = false
    newName.value = ""
    newColor.value = labelPaletteHexes[0]
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("labels.createError")
  } finally {
    busy.value = false
  }
}
const { t } = useI18n()
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open && trigger"
      ref="panelEl"
      class="fixed z-40 w-72 rounded-lg border border-border bg-white dark:bg-slate-900 p-3 shadow-xl"
      role="dialog"
      :aria-label="t('labels.setLabels')"
      :style="{ top: `${position.top}px`, left: `${position.left}px` }"
    >
      <p class="mb-2 text-xs font-medium uppercase text-muted dark:text-muted">{{ t("labels.setLabels") }}</p>
      <p v-if="error" class="mb-2 text-xs text-danger">{{ error }}</p>

      <div class="max-h-48 space-y-0.5 overflow-y-auto">
        <label
          v-for="label in allLabels"
          :key="label.id"
          class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-2 dark:hover:bg-slate-800/50"
        >
          <input
            type="checkbox"
            class="h-4 w-4 rounded border-border text-accent-text"
            :checked="selectedIds.has(label.id)"
            @change="toggle(label.id)"
          />
          <span
            class="h-3 w-3 rounded-full flex-shrink-0"
            :style="{ backgroundColor: labelColors(label.color).bg, border: '1px solid ' + labelColors(label.color).text }"
          />
          <span class="truncate text-text">{{ label.name }}</span>
        </label>
      </div>
      <p v-if="!allLabels.length" class="py-2 text-xs text-muted dark:text-muted">{{ t("labels.noLabels") }}</p>

      <template v-if="!showNewForm">
        <button
          type="button"
          class="mt-2 w-full rounded-md border border-dashed border-border px-2 py-1.5 text-xs text-muted hover:bg-surface-2 dark:hover:bg-slate-800/50"
          @click="showNewForm = true"
        >
          {{ t("labels.createNew") }}
        </button>
      </template>
      <template v-else>
        <div class="mt-2 rounded-md border border-border p-2">
          <input
            v-model="newName"
            type="text"
            class="input mb-2 w-full !py-1 !text-xs"
            :placeholder="t('labels.labelNamePlaceholder')"
            maxlength="40"
          />
          <div class="mb-2 flex flex-wrap gap-1">
            <button
              v-for="hex in labelPaletteHexes"
              :key="hex"
              type="button"
              class="h-5 w-5 rounded-full"
              :style="swatchStyle(hex, hex === newColor)"
              @click="newColor = hex"
            />
          </div>
          <div class="flex justify-end gap-1">
            <button type="button" class="btn-ghost px-2 py-0.5 text-xs" @click="showNewForm = false">{{ t("labels.cancel") }}</button>
            <button
              type="button"
              class="btn-primary !px-2 !py-0.5 !text-xs"
              :disabled="busy || !newName.trim()"
              @click="createAndToggle"
            >
              {{ t("labels.create") }}
            </button>
          </div>
        </div>
      </template>

      <div class="mt-3 flex justify-end gap-2 border-t border-border pt-2">
        <button type="button" class="btn-ghost text-xs" @click="emit('close')">{{ t("labels.cancel") }}</button>
        <button type="button" class="btn-primary text-xs" :disabled="busy" @click="save">
          {{ busy ? "Saving..." : "Save" }}
        </button>
      </div>
    </div>
  </Teleport>
</template>
