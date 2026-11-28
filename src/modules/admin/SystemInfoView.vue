<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue"
import { useI18n } from "vue-i18n"
import { fetchSystemVersions, type ServiceVersion } from "@/api/admin"
import { i18n } from "@/i18n"

const { t } = useI18n()

const rawServices = ref<ServiceVersion[]>([])
const fetchedAt = ref("")
const loading = ref(true)
const error = ref<string | null>(null)

// The SPA cannot read its own image ref from the cluster — the admin
// `/system/versions` endpoint enumerates the other services, not this one — so
// the repository is written here, and pinned by SystemInfoView.test.ts. Keep it
// the org path the HelmRelease deploys.
const spaEntry: ServiceVersion = {
  service: "portfoliost",
  version: __APP_VERSION__,
  impl: "real",
  image: `ghcr.io/marx-org/portfoliost:${__APP_VERSION__}`,
}

const services = computed(() => [spaEntry, ...rawServices.value])

const SPECIAL_SCHEDULES: Record<string, string> = {
  "@yearly": t("admin.scheduleYearly"),
  "@annually": t("admin.scheduleYearly"),
  "@monthly": t("admin.scheduleMonthly"),
  "@weekly": t("admin.scheduleWeekly"),
  "@daily": t("admin.scheduleDaily"),
  "@midnight": t("admin.scheduleDaily"),
  "@hourly": t("admin.scheduleHourly"),
}

/** Weekday/month names in the active locale, via Intl (en-US / pl-PL). */
function weekdayName(index: number): string {
  // 2024-01-07 is a Sunday; add `index` days to walk the week.
  const d = new Date(Date.UTC(2024, 0, 7 + index, 12))
  return new Intl.DateTimeFormat(localeTag(), { weekday: "long" }).format(d)
}
function monthName(index: number): string {
  const d = new Date(Date.UTC(2024, index, 15, 12))
  return new Intl.DateTimeFormat(localeTag(), { month: "long" }).format(d)
}
function localeTag(): string {
  return i18n.global.locale.value === "pl" ? "pl-PL" : "en-US"
}

function cronNumber(value: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(value)) return null
  const number = Number(value)
  return number >= min && number <= max ? number : null
}

function cronWeekday(value: string): number | null {
  const names: Record<string, number> = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 }
  const upper = value.toUpperCase()
  if (upper in names) return names[upper]
  const number = cronNumber(value, 0, 7)
  return number === 7 ? 0 : number
}

function cronMonth(value: string): number | null {
  const names: Record<string, number> = {
    JAN: 1,
    FEB: 2,
    MAR: 3,
    APR: 4,
    MAY: 5,
    JUN: 6,
    JUL: 7,
    AUG: 8,
    SEP: 9,
    OCT: 10,
    NOV: 11,
    DEC: 12,
  }
  const upper = value.toUpperCase()
  if (upper in names) return names[upper]
  return cronNumber(value, 1, 12)
}

function formatSchedule(schedule?: string): string {
  const raw = schedule?.trim()
  if (!raw) return t("admin.notScheduled")

  const special = SPECIAL_SCHEDULES[raw.toLowerCase()]
  if (special) return special

  const fields = raw.split(/\s+/)
  if (fields.length !== 5) return raw

  const [minute, hour, dayOfMonth, month, dayOfWeek] = fields
  const minuteNumber = cronNumber(minute, 0, 59)
  const hourNumber = cronNumber(hour, 0, 23)
  if (minuteNumber === null || hourNumber === null) {
    if (minute === "*/1" && hour === "*" && dayOfMonth === "*" && month === "*" && dayOfWeek === "*") {
      return t("admin.everyMinute")
    }
    const minuteInterval = /^\*\/(\d+)$/.exec(minute)
    if (minuteInterval && hour === "*" && dayOfMonth === "*" && month === "*" && dayOfWeek === "*") {
      return t("admin.everyMinutes", { n: minuteInterval[1] })
    }
    return raw
  }

  const time = `${String(hourNumber).padStart(2, "0")}:${String(minuteNumber).padStart(2, "0")}`
  if (dayOfMonth === "*" && month === "*" && dayOfWeek === "*") {
    return t("admin.everyDayAt", { time })
  }

  if (dayOfMonth === "*" && month === "*" && dayOfWeek !== "*") {
    const weekday = cronWeekday(dayOfWeek)
    return weekday === null ? raw : t("admin.everyWeekdayAt", { weekday: weekdayName(weekday), time })
  }

  if (dayOfMonth !== "*" && month === "*" && dayOfWeek === "*") {
    const day = cronNumber(dayOfMonth, 1, 31)
    return day === null ? raw : t("admin.onDayOfMonthAt", { day, time })
  }

  if (dayOfMonth !== "*" && month !== "*" && dayOfWeek === "*") {
    const day = cronNumber(dayOfMonth, 1, 31)
    const monthNumber = cronMonth(month)
    return day === null || monthNumber === null ? raw : t("admin.everyMonthDayAt", { month: monthName(monthNumber - 1), day, time })
  }

  return raw
}

async function load() {
  try {
    loading.value = true
    const res = await fetchSystemVersions()
    rawServices.value = res.services
    fetchedAt.value = res.fetchedAt
  } catch (e) {
    error.value = e instanceof Error ? e.message : t("admin.loadError")
  } finally {
    loading.value = false
  }
}

let timer: ReturnType<typeof setInterval>
onMounted(() => {
  load()
  timer = setInterval(load, 30_000)
})
onUnmounted(() => clearInterval(timer))

function implBadge(svc: ServiceVersion) {
  if (svc.impl === "real") return { label: t("admin.badgeDeployment"), class: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" }
  if (svc.impl === "mock") return { label: t("admin.badgeMock"), class: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" }
  // A green "Job" badge read as "running". Three of the pfire CronJobs are
  // suspended, and jobshot is a Deployment rather than a schedule — so say
  // which, from the schedule/suspend the endpoint now reports (§80.1).
  if (svc.impl === "job") {
    if (!svc.schedule) return { label: t("admin.badgeJob"), class: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400" }
    if (svc.suspended) return { label: t("admin.badgeJobSuspended"), class: "bg-surface-2 text-muted" }
    return { label: t("admin.badgeJobScheduled"), class: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400" }
  }
  return { label: t("admin.badgeUnreachable"), class: "bg-danger-soft text-danger-text dark:text-danger" }
}

function displayRef(svc: ServiceVersion) {
  return svc.image ?? svc.version
}
</script>

<template>
  <div class="space-y-3">
    <header class="page-header">
      <div>
        <p class="page-eyebrow"><span class="signal-dot" /> {{ t("admin.systemEyebrow") }}</p>
        <h1 class="page-title">{{ t("admin.systemTitle") }}</h1>
      </div>
    </header>

    <div v-if="loading && !services.length" class="text-sm text-muted">{{ t("admin.loading") }}</div>
    <div v-else-if="error" class="text-sm text-danger">{{ error }}</div>

    <div v-else class="space-y-3">
      <div
        v-for="svc in services"
        :key="svc.service"
        class="card flex items-center justify-between p-4"
        :data-testid="`sys-row-${svc.service}`"
      >
        <div>
          <div class="font-medium text-text">{{ svc.service }}</div>
          <div class="text-sm text-muted" :data-testid="`sys-ref-${svc.service}`">
            {{ displayRef(svc) }}
          </div>
          <div
            v-if="svc.impl === 'job'"
            class="text-xs text-muted"
            :data-testid="`sys-schedule-${svc.service}`"
          >
            <span>{{ formatSchedule(svc.schedule) }}</span>
            <span v-if="svc.schedule" class="ml-1 font-mono text-muted">({{ svc.schedule }})</span>
            <span v-if="svc.suspended" class="ml-1 font-semibold">{{ t("admin.suspended") }}</span>
          </div>
        </div>
        <span
          class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
          :class="implBadge(svc).class"
        >
          {{ implBadge(svc).label }}
        </span>
      </div>
    </div>

    <p v-if="fetchedAt" class="mt-4 text-xs text-muted">
      {{ t("admin.lastUpdated", { time: new Date(fetchedAt).toLocaleTimeString() }) }}
    </p>
  </div>
</template>
