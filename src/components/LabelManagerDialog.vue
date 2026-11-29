<script setup lang="ts">
import { useI18n } from "vue-i18n"
import { ref, watch } from "vue"
import { storeToRefs } from "pinia"
import { useLabelsStore } from "@/stores/labels"
import { labelColors, labelPaletteHexes } from "@/utils/labelColors"
import type { Label } from "@/api/labels"

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const store = useLabelsStore()
const { labels } = storeToRefs(store)
const busy = ref(false)
const error = ref<string | null>(null)

const newName = ref("")
const newColor = ref(labelPaletteHexes[0])
const editingId = ref<string | null>(null)
const editingName = ref("")
const editingColor = ref("")
const deleteId = ref<string | null>(null)
const deleteBusy = ref(false)

watch(
  () => props.open,
  (v) => {
    if (v) {
      error.value = null
      editingId.value = null
      deleteId.value = null
      newName.value = ""
      newColor.value = labelPaletteHexes[0]
      void store.fetchLabels().catch(() => {})
    }
  },
  { immediate: true },
)

function swatchStyle(hex: string, selected: boolean) {
  const c = labelColors(hex)
  return {
    backgroundColor: c.bg,
    color: c.text,
    boxShadow: selected ? `0 0 0 2px ${c.text}` : "none",
  }
}

async function handleCreate() {
  if (!newName.value.trim()) return
  busy.value = true
  error.value = null
  try {
    await store.addLabel({ name: newName.value.trim(), color: newColor.value })
    newName.value = ""
    newColor.value = labelPaletteHexes[0]
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("labels.createError")
  } finally {
    busy.value = false
  }
}

function startEdit(label: Label) {
  editingId.value = label.id
  editingName.value = label.name
  editingColor.value = label.color
}

async function saveEdit() {
  if (!editingId.value || !editingName.value.trim()) return
  busy.value = true
  error.value = null
  try {
    await store.editLabel(editingId.value, {
      name: editingName.value.trim(),
      color: editingColor.value,
    })
    editingId.value = null
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("labels.updateError")
  } finally {
    busy.value = false
  }
}

function startDelete(id: string) {
  deleteId.value = id
}

async function confirmDelete() {
  if (!deleteId.value) return
  deleteBusy.value = true
  error.value = null
  try {
    await store.removeLabel(deleteId.value)
    deleteId.value = null
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("labels.deleteError")
  } finally {
    deleteBusy.value = false
  }
}
const { t } = useI18n()
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-24" @click.self="emit('close')">
      <div class="card w-full max-w-lg p-6" role="dialog" aria-modal="true" :aria-label="t('labels.manageTitle')">
        <div class="mb-4 flex items-center justify-between">
          <h3 class="text-base font-semibold">{{ t("labels.manageTitle") }}</h3>
          <button type="button" class="btn-ghost px-2 py-1 text-sm" @click="emit('close')">{{ t("labels.close") }}</button>
        </div>

        <!-- Create form -->
        <div class="mb-4 rounded-lg border border-border p-3">
          <p class="mb-2 text-xs font-medium uppercase text-muted dark:text-muted">{{ t("labels.newLabel") }}</p>
          <form class="flex items-end gap-3" @submit.prevent="handleCreate">
            <label class="flex-1">
              <span class="label">{{ t("labels.name") }}</span>
              <input v-model="newName" type="text" class="input" required maxlength="40" :placeholder="t('labels.namePlaceholder')" />
            </label>
            <div>
              <span class="label">{{ t("labels.colour") }}</span>
              <div class="flex flex-wrap gap-1 pt-1">
                <button
                  v-for="hex in labelPaletteHexes"
                  :key="hex"
                  type="button"
                  class="h-6 w-6 rounded-full"
                  :style="swatchStyle(hex, newColor === hex)"
                  @click="newColor = hex"
                />
              </div>
            </div>
            <button type="submit" class="btn-primary" :disabled="busy || !newName.trim()">{{ t("labels.add") }}</button>
          </form>
        </div>

        <p v-if="error" class="mb-3 text-sm text-danger">{{ error }}</p>

        <!-- Label list -->
        <div class="max-h-72 space-y-1 overflow-y-auto">
          <div v-if="!labels.length" class="py-4 text-center text-sm text-muted dark:text-muted">{{ t("labels.none") }}</div>
          <div v-for="label in labels" :key="label.id" class="group flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-surface-2 dark:hover:bg-slate-800/50">
            <!-- View mode -->
            <template v-if="editingId !== label.id">
              <span class="h-3 w-3 rounded-full flex-shrink-0" :style="{ backgroundColor: labelColors(label.color).bg, border: '1px solid ' + labelColors(label.color).text }" />
              <span class="flex-1 truncate text-sm text-text">{{ label.name }}</span>
              <button type="button" class="btn-ghost px-2 py-1 text-xs opacity-0 group-hover:opacity-100" @click="startEdit(label)">{{ t("labels.edit") }}</button>
              <button type="button" class="btn-ghost px-2 py-1 text-xs text-danger opacity-0 group-hover:opacity-100" @click="startDelete(label.id)">{{ t("labels.delete") }}</button>
            </template>
            <!-- Edit mode -->
            <template v-else>
              <input v-model="editingName" data-testid="lm-edit-name" type="text" class="input flex-1 !py-1" maxlength="40" />
              <div class="flex gap-1">
                <button
                  v-for="hex in labelPaletteHexes"
                  :key="hex"
                  type="button"
                  class="h-5 w-5 rounded-full"
                  :style="swatchStyle(hex, editingColor === hex)"
                  @click="editingColor = hex"
                />
              </div>
              <button type="button" class="btn-ghost px-2 py-1 text-xs text-emerald" :disabled="busy" @click="saveEdit">{{ t("labels.save") }}</button>
              <button type="button" class="btn-ghost px-2 py-1 text-xs" @click="editingId = null">{{ t("labels.cancel") }}</button>
            </template>
          </div>
        </div>

        <!-- Delete confirmation -->
        <Teleport to="body">
          <div v-if="deleteId" class="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/40 p-4" @click.self="deleteId = null">
            <div class="card w-full max-w-sm p-6" role="dialog" :aria-label="t('labels.deleteTitle')">
              <h4 class="mb-2 text-sm font-semibold">{{ t("labels.deleteConfirm") }}</h4>
              <p class="mb-4 text-sm text-muted">
                {{ t("labels.deleteBody") }}
              </p>
              <div class="flex justify-end gap-2">
                <button type="button" class="btn-ghost" @click="deleteId = null">{{ t("labels.cancel") }}</button>
                <button type="button" class="btn-danger" :disabled="deleteBusy" data-testid="lm-confirm-delete" @click="confirmDelete">
                  {{ deleteBusy ? t("labels.deleting") : t("labels.delete") }}
                </button>
              </div>
            </div>
          </div>
        </Teleport>
      </div>
    </div>
  </Teleport>
</template>
