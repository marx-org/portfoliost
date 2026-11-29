<script setup lang="ts">
import { useI18n } from "vue-i18n"
import { computed, onMounted } from "vue"
import { storeToRefs } from "pinia"
import { useLabelsStore } from "@/stores/labels"
import LabelBadge from "@/components/LabelBadge.vue"

const props = defineProps<{ modelValue: string[] }>()
const emit = defineEmits<{ "update:modelValue": [ids: string[]]; manage: [] }>()

const store = useLabelsStore()
const { labels } = storeToRefs(store)
const selected = computed(() => new Set(props.modelValue))

onMounted(() => {
  if (!store.labels.length && !store.loading) void store.fetchLabels().catch(() => {})
})

function toggle(id: string) {
  const next = selected.value.has(id)
    ? props.modelValue.filter((s) => s !== id)
    : [...props.modelValue, id]
  emit("update:modelValue", next)
}
const { t } = useI18n()
</script>

<template>
  <div class="flex flex-wrap items-center gap-2" data-testid="label-filter-bar">
    <span class="text-xs font-medium uppercase text-muted dark:text-muted">{{ t("labels.title") }}</span>
    <LabelBadge
      v-for="l in labels"
      :key="l.id"
      :label="l"
      :active="selected.has(l.id)"
      class="opacity-60 dark:opacity-50 hover:opacity-100 dark:hover:opacity-100"
      @click="toggle(l.id)"
    />
    <button
      type="button"
      class="text-xs text-accent-text hover:text-accent-text dark:hover:text-blue-300 underline"
      @click="emit('manage')"
    >
      {{ t("labels.manage") }}
    </button>
  </div>
</template>
