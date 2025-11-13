<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue'
import RepuestoForm from '~/components/RepuestoForm.vue'

definePageMeta({ layout: 'admin' })

/* ------------ Tipos ------------- */
type CatalogoOpt = { id:number; nombre:string }
type CatalogoProveedor = { id:number; nombre:string }

type Repuesto = {
  id: number
  nombre: string
  descripcion?: string
  costo: number
  id_estado_repuesto: number
  estado: string
  id_tipo_repuesto: number
  tipo: string
  id_proveedor: number
  proveedor: string
}

/* ------------ Estado UI ------------- */
const search = reactive({
  q: '',
  id_estado_repuesto: '' as number | '',
  id_tipo_repuesto: '' as number | '',
  id_proveedor: '' as number | '',
  costoMin: '' as number | '' | string,
  costoMax: '' as number | '' | string,
})

const items = ref<Repuesto[]>([])
const loading = ref(false)
const errorMsg = ref('')

const showForm = ref(false)
const editing = ref<Repuesto | null>(null)

const showConfirmModal = ref(false)
const toDelete = ref<Repuesto | null>(null)

let abortCtrl: AbortController | null = null
let debounceId: number | null = null

/* ------------ Catálogos ------------- */
const catalogos = reactive<{
  estados: CatalogoOpt[]
  tipos: CatalogoOpt[]
  proveedores: CatalogoProveedor[]
}>({ estados: [], tipos: [], proveedores: [] })

async function loadCatalogos() {
  const res = await $fetch<any>('/api/repuestos/catalogos', { headers: { 'Cache-Control': 'no-store' } })
  catalogos.estados = (res?.estados || []).map((s:any)=>({ id:Number(s.id), nombre:String(s.nombre) }))
  catalogos.tipos = (res?.tipos || []).map((t:any)=>({ id:Number(t.id), nombre:String(t.nombre) }))
  catalogos.proveedores = (res?.proveedores || []).map((p:any)=>({ id:Number(p.id), nombre:String(p.nombre) }))
}

/* ------------ Normalización ------------- */
function normalizeOne(r:any): Repuesto {
  return {
    id: Number(r.id ?? r.id_repuesto ?? 0),
    nombre: String(r.nombre ?? ''),
    descripcion: r.descripcion ?? '',
    costo: Number(r.costo ?? 0),
    id_estado_repuesto: Number(r.id_estado_repuesto ?? r.estado?.id_estado_repuesto ?? 0),
    estado: String(r.estado?.nombre_estado ?? r.estado ?? ''),
    id_tipo_repuesto: Number(r.id_tipo_repuesto ?? r.tipo?.id_tipo_repuesto ?? 0),
    tipo: String(r.tipo?.nombre_tipo ?? r.tipo ?? ''),
    id_proveedor: Number(r.id_proveedor ?? r.proveedor?.id_proveedor ?? 0),
    proveedor: String(r.proveedor?.nombre ?? r.proveedor ?? ''),
  }
}
const normalizeMany = (arr:any[]) => (arr||[]).map(normalizeOne)

/* ------------ Carga ------------- */
async function load() {
  if (abortCtrl) abortCtrl.abort()
  abortCtrl = new AbortController()
  loading.value = true
  errorMsg.value = ''
  try {
    const res = await $fetch<any>('/api/repuestos', {
      query: {
        q: search.q || undefined,
        id_estado_repuesto: search.id_estado_repuesto || undefined,
        id_tipo_repuesto: search.id_tipo_repuesto || undefined,
        id_proveedor: search.id_proveedor || undefined,
        costoMin: search.costoMin !== '' ? search.costoMin : undefined,
        costoMax: search.costoMax !== '' ? search.costoMax : undefined,
        pageSize: 100,
        sortBy: 'id_repuesto',
        sortOrder: 'desc',
      },
      signal: abortCtrl.signal as any,
      headers: { 'Cache-Control': 'no-store' }
    })
    const list = Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : [])
    items.value = normalizeMany(list)
  } catch (e:any) {
    if (e?.name !== 'AbortError') errorMsg.value = e?.data?.message || e?.message || 'Error cargando repuestos'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await loadCatalogos()
  await load()
})

watch(() => ({ ...search }), () => {
  if (debounceId) window.clearTimeout(debounceId)
  debounceId = window.setTimeout(load, 300)
}, { deep: true })

const filtered = computed(() => items.value)

/* ------------ Acciones ------------- */
function openCreate() {
  editing.value = null
  showForm.value = true
}

function openEdit(row: Repuesto) {
  editing.value = { ...row }
  showForm.value = true
}

function askDelete(row: Repuesto) {
  toDelete.value = row
  showConfirmModal.value = true
}
function cancelDelete() {
  toDelete.value = null
  showConfirmModal.value = false
}

async function removeOne() {
  if (!toDelete.value) return
  try {
    await $fetch(`/api/repuestos/${toDelete.value.id}`, { method: 'DELETE' } as any)
  } catch (e:any) {
    alert(e?.data?.message || e?.message || 'No se pudo eliminar')
  } finally {
    cancelDelete()
    load()
  }
}

/* ------------ Guardar (callback del Form) ------------- */
async function handleSave(payload: {
  id?: number
  nombre: string
  descripcion?: string
  costo: number | string
  id_estado_repuesto: number
  id_tipo_repuesto: number
  id_proveedor: number
}) {
  try {
    const body = {
      nombre: payload.nombre,
      descripcion: payload.descripcion || undefined,
      costo: Number(payload.costo),
      id_estado_repuesto: Number(payload.id_estado_repuesto),
      id_tipo_repuesto: Number(payload.id_tipo_repuesto),
      id_proveedor: Number(payload.id_proveedor),
    }
    if (payload.id) {
      await $fetch(`/api/repuestos/${payload.id}`, { method:'PUT', body } as any)
    } else {
      await $fetch('/api/repuestos', { method:'POST', body } as any)
    }
    showForm.value = false
    await load()
  } catch (e:any) {
    alert(e?.data?.message || e?.message || 'No se pudo guardar el repuesto')
  }
}

/* ------------ Helpers UI ------------- */
const fmtMoney = (n:number) => new Intl.NumberFormat('es-CL',{ style:'currency', currency:'CLP', maximumFractionDigits:0 }).format(n)
</script>

<template>
  <div class="grid">
    <!-- Filtros -->
    <div class="card">
      <h3>Repuestos</h3>
      <div class="filters">
        <div>
          <label class="label">Buscar</label>
          <input class="input" placeholder="Nombre, descripción, proveedor…" v-model="search.q" />
        </div>

        <div>
          <label class="label">Estado</label>
          <select class="select" v-model.number="search.id_estado_repuesto">
            <option :value="''">Todos</option>
            <option v-for="s in catalogos.estados" :key="s.id" :value="s.id">{{ s.nombre }}</option>
          </select>
        </div>

        <div>
          <label class="label">Tipo</label>
          <select class="select" v-model.number="search.id_tipo_repuesto">
            <option :value="''">Todos</option>
            <option v-for="t in catalogos.tipos" :key="t.id" :value="t.id">{{ t.nombre }}</option>
          </select>
        </div>

        <div>
          <label class="label">Proveedor</label>
          <select class="select" v-model.number="search.id_proveedor">
            <option :value="''">Todos</option>
            <option v-for="p in catalogos.proveedores" :key="p.id" :value="p.id">{{ p.nombre }}</option>
          </select>
        </div>

        <div>
          <label class="label">Costo Mín</label>
          <input class="input" type="number" min="0" v-model.number="search.costoMin" />
        </div>
        <div>
          <label class="label">Costo Máx</label>
          <input class="input" type="number" min="0" v-model.number="search.costoMax" />
        </div>

        <div style="grid-column: -2 / -1; display:flex; align-items:end; justify-content:end">
          <button class="btn" @click="openCreate">+ Nuevo Repuesto</button>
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
            <th>Nombre</th>
            <th>Estado</th>
            <th>Tipo</th>
            <th>Proveedor</th>
            <th>Costo</th>
            <th>Descripción</th>
            <th style="width:120px"></th>
          </tr>
        </thead>

        <tbody>
          <tr v-if="loading">
            <td colspan="8" style="text-align:center;">Cargando…</td>
          </tr>
          <tr v-else-if="filtered.length === 0">
            <td colspan="8" style="text-align:center;">Sin resultados</td>
          </tr>
          <tr v-else v-for="row in filtered" :key="row.id">
            <td>{{ row.id }}</td>
            <td>{{ row.nombre }}</td>
            <td>{{ row.estado || '—' }}</td>
            <td>{{ row.tipo || '—' }}</td>
            <td>{{ row.proveedor || '—' }}</td>
            <td>{{ fmtMoney(row.costo) }}</td>
            <td style="max-width:360px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">{{ row.descripcion || '—' }}</td>
            <td style="display:flex; gap:.5rem">
              <button class="row-action" title="Editar" @click="openEdit(row)">✏️</button>
              <button class="row-action danger" title="Eliminar" @click="askDelete(row)">🗑</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Modal Form -->
    <div v-if="showForm" class="backdrop">
      <div class="card" style="width:min(760px, 92vw);">
        <h3 style="margin-top:0">{{ editing ? 'Editar Repuesto' : 'Nuevo Repuesto' }}</h3>

        <RepuestoForm
          :initial="editing ? {
            id: editing.id,
            nombre: editing.nombre,
            descripcion: editing.descripcion,
            costo: editing.costo,
            id_estado_repuesto: editing.id_estado_repuesto,
            id_tipo_repuesto: editing.id_tipo_repuesto,
            id_proveedor: editing.id_proveedor,
          } : {}"
          :estados="catalogos.estados"
          :tipos="catalogos.tipos"
          :proveedores="catalogos.proveedores"
          @cancel="showForm=false"
          @save="handleSave"
        />
      </div>
    </div>

    <!-- Modal Eliminar -->
    <div v-if="showConfirmModal" class="backdrop">
      <div class="card" style="width:min(420px, 90vw); text-align:center;">
        <h3 style="color:#dc2626">Confirmar Eliminación</h3>
        <p v-if="toDelete">¿Eliminar repuesto <strong>#{{ toDelete.id }}</strong> <strong class="code">{{ toDelete.nombre }}</strong>?</p>
        <div style="display:flex; justify-content:center; gap:1rem; margin-top:1.5rem;">
          <button class="btn" style="background:#6b7280" @click="cancelDelete">Cancelar</button>
          <button class="btn danger-btn" @click="removeOne">Eliminar</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.grid { display: grid; gap: 1rem; }
.card { background:#fff; border-radius:12px; box-shadow:0 1px 3px rgba(0,0,0,.08); padding:1rem; }
.filters { display:grid; grid-template-columns:repeat(6,1fr); gap:1rem; align-items:end; }
.label { font-size:.85rem; font-weight:600; color:#4b5563; margin-bottom:.35rem; }
.input,.select { width:100%; border:1px solid #e5e7eb; border-radius:10px; padding:.5rem .75rem; }
.input:focus,.select:focus { border-color:#3b82f6; box-shadow:0 0 0 3px rgba(59,130,246,.25); }
.btn { background:#2563eb; color:#fff; border:none; border-radius:10px; padding:.55rem .9rem; font-weight:600; cursor:pointer; }
.btn:hover { background:#1d4ed8; }
.danger-btn { background:#dc2626; color:#fff; border:none; border-radius:10px; padding:.55rem .9rem; font-weight:600; cursor:pointer; }
.danger-btn:hover { background:#b91c1c; }
.table { width:100%; border-collapse:collapse; }
.table th, .table td { border-top:1px solid #e5e7eb; padding:.65rem .75rem; font-size:.9rem; vertical-align: top; }
.table th { background:#f3f4f6; color:#374151; }
.table tr:hover { background:#f9fafb; }
.code { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Courier New", monospace; }
.row-action { background:transparent; border:1px solid #e5e7eb; border-radius:8px; padding:.25rem .5rem; cursor:pointer; }
.row-action:hover { background:#f3f4f6; }
.row-action.danger:hover { background:#fee2e2; }
.error { color:#dc2626; margin-top:.75rem; text-align:right; }
.backdrop { position:fixed; inset:0; background:rgba(0,0,0,.4); display:grid; place-items:center; z-index:50; }
</style>
