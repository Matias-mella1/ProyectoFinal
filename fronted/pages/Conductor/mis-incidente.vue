<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useAuth } from '~/composables/useAuth'
import IncidenteForm from '~/components/Cond-IncForm.vue'
import IncidentMap from '~/components/incidenteMap.vue'

definePageMeta({ layout: 'admin' })

/* ---------------- Tipos ---------------- */
type Incidente = {
  id: number
  id_usuario: number
  bus: { id: number | null; label: string }
  fecha: string
  urgencia?: string
  ubicacion?: string
  descripcion?: string
  estadoId?: number | null
  estado?: string | null
  tipoId?: number | null
  tipo?: string | null
}

type CatalogoBus = { id:number; label:string }
type CatalogoOpt = { id:number; nombre:string }
type SuggestedBus = { busId: number; busLabel: string } | null

/* ---------------- Auth ---------------- */
const { user } = useAuth()
const currentUserId = computed<number | null>(() =>
  (user.value?.id_usuario ?? user.value?.id ?? null) as number | null
)

/* -------------- Estado UI -------------- */
const search = reactive({
  q: '' as string,
  from: '' as string,
  to: '' as string
})

const items = ref<Incidente[]>([])
const loading = ref(false)
const errorMsg = ref('')

const showForm = ref(false)
const editing = ref<Incidente | null>(null)

const showMap = ref(false)
const mapAddress = ref('')

let abortCtrl: AbortController | null = null
let debounceId: number | null = null

/* -------------- Catálogos -------------- */
// solo estados y tipos desde el catálogo general
const estadosCat = ref<CatalogoOpt[]>([])
const tiposCat   = ref<CatalogoOpt[]>([])

// buses SOLO del conductor (desde turnos)
const busesConductor = ref<CatalogoBus[]>([])

async function loadEstadosTipos() {
  try {
    const res = await $fetch<any>('/api/incidentes/catalogos', { headers: { 'Cache-Control': 'no-store' } })
    estadosCat.value = (res?.estados || []).map((s:any) => ({
      id: Number(s.id ?? s.id_estado_incidente ?? s.value),
      nombre: String(s.nombre ?? s.nombre_estado ?? s.label ?? s),
    }))
    tiposCat.value = (res?.tipos || []).map((t:any) => ({
      id: Number(t.id ?? t.id_tipo_incidente ?? t.value),
      nombre: String(t.nombre ?? t.nombre_tipo ?? t.label ?? t),
    }))
  } catch (e) {
    console.error('Error cargando estados/tipos', e)
    estadosCat.value = []
    tiposCat.value = []
  }
}

async function loadBusesConductor() {
  if (!currentUserId.value) return
  try {
    const res = await $fetch<{ items: CatalogoBus[] }>('/api/conductor/buses', {
      query: {
        id_usuario: currentUserId.value,
        days: 90, // o from/to si prefieres
      },
      headers: { 'Cache-Control': 'no-store' }
    })
    busesConductor.value = res.items || []
  } catch (e) {
    console.error('Error cargando buses del conductor', e)
    busesConductor.value = []
  }
}

/* ----------- Sugerencia de bus por fecha ----------- */
const suggested = ref<SuggestedBus>(null)
async function fetchSuggestedBusByFecha(fechaIso: string) {
  if (!currentUserId.value) { suggested.value = null; return }
  try {
    const r = await $fetch<{ suggested: { busId:number; busLabel:string } | null }>(
      '/api/conductor/turnos/sugerido',
      {
        query: {
          id_usuario: currentUserId.value,
          fecha: fechaIso,
          graceHours: 24
        },
        headers: { 'Cache-Control': 'no-store' }
      }
    )
    suggested.value = r?.suggested ? { busId: r.suggested.busId, busLabel: r.suggested.busLabel } : null
  } catch {
    suggested.value = null
  }
}

/* Mezclar sugerido si no está en la lista */
const busesForForm = computed<CatalogoBus[]>(() => {
  const base = busesConductor.value || []
  if (suggested.value?.busId) {
    const exists = base.some(b => Number(b.id) === Number(suggested.value!.busId))
    return exists ? base : [{ id: suggested.value.busId, label: suggested.value.busLabel }, ...base]
  }
  return base
})

/* -------------- Utilidades -------------- */
function ymdOr(raw: unknown): string {
  if (!raw) return ''
  const d = raw instanceof Date ? raw : new Date(String(raw))
  if (!Number.isFinite(+d)) return String(raw).slice(0, 10)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
function extractBusLabel(r: any): string {
  const b = r?.bus
  if (!b) return '—'
  if (typeof b === 'string') return b || '—'
  const patente = b?.patente ?? b?.label ?? ''
  const modelo = b?.modelo ?? ''
  return patente ? `${patente}${modelo ? ' - ' + modelo : ''}` : (b?.label || '—')
}
function normalizeOne(r: any): Incidente {
  const rawBusId =
    r?.id_bus ??
    (typeof r?.bus === 'object' ? (r.bus.id ?? r.bus.id_bus) : undefined)
  const estadoNombre =
    (typeof r?.estado === 'string' ? r.estado :
      (r?.estado?.nombre ?? r?.estado?.nombre_estado)) ?? null
  const tipoNombre =
    (typeof r?.tipo === 'string' ? r.tipo :
      (r?.tipo?.nombre ?? r?.tipo?.nombre_tipo)) ?? null

  return {
    id: Number(r?.id ?? r?.id_incidente ?? r?.idIncidente ?? 0),
    id_usuario: Number(r?.id_usuario ?? r?.usuario?.id ?? 0),
    bus: { id: Number(rawBusId || 0) || null, label: extractBusLabel(r) },
    fecha: ymdOr(r?.fecha),
    urgencia: r?.urgencia ?? '',
    ubicacion: r?.ubicacion ?? '',
    descripcion: r?.descripcion ?? '',
    estadoId:
      Number(r?.id_estado_incidente ?? r?.estado?.id ?? r?.estado?.id_estado_incidente ?? 0) || null,
    estado: estadoNombre ? String(estadoNombre) : null,
    tipoId:
      Number(r?.id_tipo_incidente ?? r?.tipo?.id ?? r?.tipo?.id_tipo_incidente ?? 0) || null,
    tipo: tipoNombre ? String(tipoNombre) : null
  }
}

/* --------------- Carga API --------------- */
async function load(): Promise<void> {
  if (!currentUserId.value) return
  if (abortCtrl) abortCtrl.abort()
  abortCtrl = new AbortController()
  loading.value = true
  errorMsg.value = ''
  try {
    const query: Record<string, any> = {
      limit: 100,
      q: search.q || undefined,
      from: search.from || undefined,
      to: search.to || undefined,
      id_usuario: currentUserId.value
    }

    const res = await $fetch<{ items?: any[] } | any>('/api/conductor/incidentes', {
      query,
      signal: abortCtrl.signal as any,
      headers: { 'Cache-Control': 'no-store' }
    })

    const list = Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : [])
    const mineOnly = list.filter((r: any) => Number(r?.id_usuario) === currentUserId.value)
    items.value = mineOnly.map(normalizeOne)
  } catch (e: any) {
    if (e?.name !== 'AbortError') {
      errorMsg.value = e?.data?.message || e?.message || 'Error cargando incidentes'
    }
  } finally {
    loading.value = false
  }
}

/* ----------- Espera auth lista ----------- */
async function waitAuthReady(timeoutMs = 5000): Promise<void> {
  const start = Date.now()
  while (!currentUserId.value && Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 50))
  }
}

/* --------------- Ciclo de vida --------------- */
onMounted(async () => {
  await waitAuthReady()
  await Promise.all([
    loadEstadosTipos(),
    loadBusesConductor()
  ])
  await load()
})

watch(() => user.value?.id_usuario ?? user.value?.id, async () => {
  await loadBusesConductor()
  await load()
})

watch(() => ({ ...search }), () => {
  if (debounceId) window.clearTimeout(debounceId)
  debounceId = window.setTimeout(load, 300)
}, { deep: true })

/* ----------------- ABM ----------------- */
function openCreate(): void {
  showForm.value = true
  editing.value = null
  const today = new Date().toISOString().slice(0, 10)
  fetchSuggestedBusByFecha(today)
}

function openEdit(row: Incidente): void {
  if (currentUserId.value && row.id_usuario !== currentUserId.value) {
    alert('No puedes editar incidentes de otros usuarios.')
    return
  }
  editing.value = { ...row }
  showForm.value = true
  if (row.fecha) fetchSuggestedBusByFecha(row.fecha)
}

async function handleSave(payload: {
  id?: number
  id_bus: number | null
  id_usuario?: number
  fecha: string
  urgencia?: string
  ubicacion?: string
  descripcion?: string
  id_estado_incidente?: number | ''
  id_tipo_incidente: number | ''
}): Promise<void> {
  try {
    const uid = currentUserId.value
    if (!uid && !payload.id) throw new Error('No se pudo determinar el id_usuario. Inicia sesión.')

    const idBusFinal =
      suggested.value?.busId ??
      (payload.id_bus != null ? Number(payload.id_bus) : NaN)

    if (!Number.isFinite(idBusFinal)) {
      throw new Error('No se pudo determinar el bus para el incidente.')
    }

    const body: Record<string, any> = {
      id_bus: idBusFinal,
      id_usuario: Number(payload.id_usuario ?? uid!),
      fecha: payload.fecha,
      urgencia: payload.urgencia || undefined,
      ubicacion: payload.ubicacion || undefined,
      descripcion: payload.descripcion || undefined,
      id_tipo_incidente: Number(payload.id_tipo_incidente)
    }
    if (payload.id_estado_incidente != null && payload.id_estado_incidente !== '') {
      body.id_estado_incidente = Number(payload.id_estado_incidente)
    }

    if (payload.id) {
      if (editing.value && editing.value.id_usuario !== uid) {
        throw new Error('No puedes editar incidentes de otros usuarios.')
      }
      await $fetch(`/api/incidentes/${payload.id}`, { method: 'PUT', body } as any)
    } else {
      await $fetch('/api/incidentes', { method: 'POST', body } as any)
    }

    showForm.value = false
    await load()
  } catch (e: any) {
    alert(e?.data?.message || e?.message || 'No se pudo guardar el incidente')
  }
}

/* --------------- Mapa --------------- */
function verMapa(row: Incidente): void {
  mapAddress.value = row.ubicacion || ''
  showMap.value = true
}
</script>

<template>
  <div class="grid">
    <!-- Encabezado y filtros -->
    <div class="card">
      <h3>
        Mis Incidentes
        <span class="chip">Conductor</span>
      </h3>

      <div class="filters">
        <div>
          <label class="label">Buscar</label>
          <input class="input" placeholder="Texto en descripción/ubicación…" v-model="search.q" />
        </div>
        <div>
          <label class="label">Desde</label>
          <input class="input" type="date" v-model="search.from" />
        </div>
        <div>
          <label class="label">Hasta</label>
          <input class="input" type="date" v-model="search.to" />
        </div>
        <div class="actions">
          <button class="btn" @click="openCreate">+ Nuevo Incidente</button>
        </div>
      </div>

      <p v-if="errorMsg" class="error">{{ errorMsg }}</p>
    </div>

    <!-- Tabla -->
    <div class="card">
      <table class="table">
        <thead>
          <tr>
            <th>#</th>
            <th>Bus</th>
            <th>Fecha</th>
            <th>Urgencia</th>
            <th>Estado</th>
            <th>Tipo</th>
            <th>Ubicación</th>
            <th>Descripción</th>
            <th style="width:200px"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading">
            <td colspan="9" style="text-align:center;">Cargando…</td>
          </tr>
          <tr v-else-if="items.length === 0">
            <td colspan="9" style="text-align:center;">Sin resultados</td>
          </tr>
          <tr v-else v-for="row in items" :key="row.id">
            <td>{{ row.id }}</td>
            <td>{{ row.bus?.label || '—' }}</td>
            <td>{{ row.fecha }}</td>
            <td>{{ row.urgencia || '—' }}</td>
            <td>{{ row.estado || '—' }}</td>
            <td>{{ row.tipo || '—' }}</td>
            <td>{{ row.ubicacion || '—' }}</td>
            <td style="max-width:340px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
              {{ row.descripcion || '—' }}
            </td>
            <td style="display:flex; gap:.5rem; flex-wrap:wrap">
              <button class="row-action" title="Ver mapa" @click="verMapa(row)">🗺 Ver mapa</button>
              <button class="row-action" title="Editar" @click="openEdit(row)">✏️</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Modal Form -->
    <div v-if="showForm" class="backdrop" @click.self="showForm = false">
      <div class="card" style="width:min(780px, 92vw);">
        <h3 style="margin-top:0">{{ editing ? 'Editar Incidente' : 'Nuevo Incidente' }}</h3>

        <IncidenteForm
          :initial="editing ? {
            id: editing.id,
            id_bus: editing.bus?.id ?? suggested?.busId ?? null,
            fecha: editing.fecha,
            urgencia: editing.urgencia,
            ubicacion: editing.ubicacion,
            descripcion: editing.descripcion,
            id_tipo_incidente: editing.tipoId ?? undefined
          } : {
            id_bus: suggested?.busId ?? null,
            fecha: new Date().toISOString().slice(0,10)
          }"
          :buses="busesForForm"
          :estados="estadosCat"
          :tipos="tiposCat"
          @cancel="showForm=false"
          @save="handleSave"
          @change-fecha="fetchSuggestedBusByFecha"
        />
        <small class="hint">
          Bus sugerido: <strong class="code">{{ suggested?.busLabel || '—' }}</strong>
        </small>
      </div>
    </div>

    <!-- Modal Mapa -->
    <div v-if="showMap" class="backdrop" @click.self="showMap=false">
      <div class="card" style="width:min(760px, 94vw);">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:.5rem;">
          <h3 style="margin:0">Ubicación del incidente</h3>
          <button class="row-action" @click="showMap=false">✖</button>
        </div>
        <IncidentMap :address="mapAddress" />
        <small class="hint">Fuente: OpenStreetMap / Nominatim.</small>
      </div>
    </div>
  </div>
</template>

<style scoped>
.grid{display:grid;gap:1rem}
.card{background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:1rem}
.filters{display:grid;grid-template-columns:1fr 180px 180px 160px;gap:1rem;align-items:end}
.label{font-size:.85rem;font-weight:600;color:#4b5563;margin-bottom:.35rem}
.input,.select{width:100%;border:1px solid #e5e7eb;border-radius:10px;padding:.5rem .75rem}
.input:focus,.select:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.25)}
.actions{display:flex;justify-content:flex-end}
.btn{background:#2563eb;color:#fff;border:none;border-radius:10px;padding:.55rem .9rem;font-weight:600;cursor:pointer}
.btn:hover{background:#1d4ed8}
.table{width:100%;border-collapse:collapse}
.table th,.table td{border-top:1px solid #e5e7eb;padding:.65rem .75rem;font-size:.9rem;vertical-align:top}
.table th{background:#f3f4f6;color:#374151}
.table tr:hover{background:#f9fafb}
.row-action{background:transparent;border:1px solid #e5e7eb;border-radius:8px;padding:.25rem .5rem;cursor:pointer}
.row-action:hover{background:#f3f4f6}
.backdrop{position:fixed;inset:0;background:rgba(0,0,0,.4);display:grid;place-items:center;z-index:50}
.error{color:#dc2626;margin-top:.75rem;text-align:right}
.hint{color:#6b7280}
.chip{margin-left:.5rem;background:#eef;border:1px solid #cdd;color:#223;padding:.1rem .45rem;border-radius:999px;font-size:.8rem}
.code{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Courier New",monospace}
</style>
