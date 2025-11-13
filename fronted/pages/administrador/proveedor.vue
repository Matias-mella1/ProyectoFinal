<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import ProveedorForm from '~/components/ProveedorForm.vue'

definePageMeta({ layout: 'admin' })

type Proveedor = {
  id: number
  nombre: string
  direccion: string
  telefono: string
  email: string
}

type Paged<T> = {
  meta?: { page: number; pageSize: number; total: number; pages: number }
  items: T[]
}

const search = reactive({
  q: '',
  page: 1,
  pageSize: 20,
})

const items = ref<Proveedor[]>([])
const meta = ref<Paged<Proveedor>['meta']>()
const loading = ref(false)
const errorMsg = ref('')

const showForm = ref(false)
const editing = ref<Proveedor | null>(null)

const showConfirmModal = ref(false)
const toDelete = ref<Proveedor | null>(null)

async function load() {
  loading.value = true
  errorMsg.value = ''
  try {
    const res = await $fetch<Paged<Proveedor> | any>('/api/proveedores', {
      query: { q: search.q || undefined, page: search.page, pageSize: search.pageSize },
      headers: { 'Cache-Control': 'no-store' },
    })
    const list = Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : [])
    items.value = (list || []).map((r: any) => ({
      id: Number(r.id ?? r.id_proveedor ?? 0),
      nombre: String(r.nombre ?? ''),
      direccion: String(r.direccion ?? ''),
      telefono: String(r.telefono ?? ''),
      email: String(r.email ?? ''),
    }))
    meta.value = res?.meta || { page: search.page, pageSize: search.pageSize, total: items.value.length, pages: 1 }
  } catch (e: any) {
    errorMsg.value = e?.data?.message || e?.message || 'Error cargando proveedores'
  } finally {
    loading.value = false
  }
}

onMounted(load)

const filtered = computed(() => items.value)

// Navegación de páginas simple
function canPrev() { return (meta.value?.page ?? 1) > 1 }
function canNext() { return (meta.value?.page ?? 1) < (meta.value?.pages ?? 1) }
function goPrev() { if (canPrev()) { search.page--; load() } }
function goNext() { if (canNext()) { search.page++; load() } }
function applySearch() { search.page = 1; load() }

function openCreate() {
  editing.value = null
  showForm.value = true
}
function openEdit(row: Proveedor) {
  editing.value = row
  showForm.value = true
}
function askDelete(row: Proveedor) {
  toDelete.value = row
  showConfirmModal.value = true
}
function cancelDelete() {
  toDelete.value = null
  showConfirmModal.value = false
}

async function handleSave(payload: {
  id?: number
  nombre: string
  direccion?: string
  telefono?: string
  email?: string
}) {
  try {
    if (payload.id) {
      await $fetch(`/api/proveedores/${payload.id}`, { method: 'PUT', body: payload } as any)
    } else {
      await $fetch('/api/proveedores', { method: 'POST', body: payload } as any)
    }
    showForm.value = false
    await load()
  } catch (e: any) {
    alert(e?.data?.message || e?.message || 'No se pudo guardar el proveedor')
  }
}

async function removeOne() {
  if (!toDelete.value) return
  try {
    await $fetch(`/api/proveedores/${toDelete.value.id}`, { method: 'DELETE' } as any)
  } catch (e: any) {
    alert(e?.data?.message || e?.message || 'No se pudo eliminar')
  } finally {
    cancelDelete()
    load()
  }
}
</script>

<template>
  <div class="grid">
    <!-- Filtros / Toolbar -->
    <div class="card">
      <h3>Proveedores</h3>
      <div class="filters">
        <div>
          <label class="label">Buscar</label>
          <input class="input" v-model="search.q" placeholder="Nombre, email, teléfono, dirección…" @keyup.enter="applySearch" />
        </div>

        <div class="toolbar-right">
          <button class="btn" @click="applySearch">🔎 Buscar</button>
          <button class="btn" @click="openCreate">+ Nuevo Proveedor</button>
        </div>
      </div>

      <p v-if="errorMsg" class="error">{{ errorMsg }}</p>
    </div>

    <!-- Tabla -->
    <div class="card">
      <table class="table">
        <thead>
          <tr>
            <th style="width:60px">#</th>
            <th>Nombre</th>
            <th>Teléfono</th>
            <th>Email</th>
            <th>Dirección</th>
            <th style="width:120px"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading"><td colspan="6" style="text-align:center;">Cargando…</td></tr>
          <tr v-else-if="filtered.length === 0"><td colspan="6" style="text-align:center;">Sin resultados</td></tr>
          <tr v-else v-for="row in filtered" :key="row.id">
            <td>{{ row.id }}</td>
            <td>{{ row.nombre }}</td>
            <td>{{ row.telefono || '—' }}</td>
            <td>{{ row.email || '—' }}</td>
            <td style="max-width:420px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
              {{ row.direccion || '—' }}
            </td>
            <td style="display:flex; gap:.5rem">
              <button class="row-action" @click="openEdit(row)">✏️</button>
              <button class="row-action danger" @click="askDelete(row)">🗑</button>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Paginación -->
      <div v-if="meta" class="pager">
        <button class="row-action" :disabled="!canPrev()" @click="goPrev">← Anterior</button>
        <span>Página {{ meta.page }} de {{ meta.pages }} ({{ meta.total }} resultados)</span>
        <button class="row-action" :disabled="!canNext()" @click="goNext">Siguiente →</button>
      </div>
    </div>

    <!-- Modal Form -->
    <div v-if="showForm" class="backdrop">
      <div class="card" style="width:min(680px, 92vw);">
        <h3 style="margin-top:0">{{ editing ? 'Editar proveedor' : 'Nuevo proveedor' }}</h3>

        <ProveedorForm
          :initial="editing || {}"
          @cancel="showForm=false"
          @save="handleSave"
        />
      </div>
    </div>

    <!-- Modal Eliminar -->
    <div v-if="showConfirmModal" class="backdrop">
      <div class="card" style="width:min(420px, 90vw); text-align:center;">
        <h3 style="color:#dc2626">Confirmar Eliminación</h3>
        <p v-if="toDelete">
          ¿Eliminar proveedor <strong class="code">{{ toDelete.nombre }}</strong>?
        </p>
        <div style="display:flex; justify-content:center; gap:1rem; margin-top:1.5rem;">
          <button class="btn" style="background:#6b7280" @click="cancelDelete">Cancelar</button>
          <button class="btn danger-btn" @click="removeOne">Eliminar</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.grid { display:grid; gap:1rem; }
.card { background:#fff; border-radius:12px; box-shadow:0 1px 3px rgba(0,0,0,.08); padding:1rem; }
.filters { display:grid; grid-template-columns:1fr auto; gap:1rem; align-items:end; }
.toolbar-right { display:flex; gap:.5rem; justify-content:flex-end; }
.label { font-size:.85rem; font-weight:600; color:#4b5563; margin-bottom:.35rem; }
.input { width:100%; border:1px solid #e5e7eb; border-radius:10px; padding:.5rem .75rem; }
.input:focus { border-color:#3b82f6; box-shadow:0 0 0 3px rgba(59,130,246,.25); }
.btn { background:#2563eb; color:#fff; border:none; border-radius:10px; padding:.55rem .9rem; font-weight:600; cursor:pointer; }
.btn:hover { background:#1d4ed8; }
.danger-btn { background:#dc2626; color:#fff; border:none; border-radius:10px; padding:.55rem .9rem; font-weight:600; cursor:pointer; }
.danger-btn:hover { background:#b91c1c; }
.table { width:100%; border-collapse:collapse; }
.table th, .table td { border-top:1px solid #e5e7eb; padding:.65rem .75rem; font-size:.9rem; vertical-align: top; }
.table th { background:#f3f4f6; color:#374151; }
.table tr:hover { background:#f9fafb; }
.row-action { background:transparent; border:1px solid #e5e7eb; border-radius:8px; padding:.25rem .5rem; cursor:pointer; }
.row-action:hover { background:#f3f4f6; }
.row-action.danger:hover { background:#fee2e2; }
.error { color:#dc2626; margin-top:.75rem; text-align:right; }
.backdrop { position:fixed; inset:0; background:rgba(0,0,0,.4); display:grid; place-items:center; z-index:50; }
.pager { display:flex; gap:.75rem; align-items:center; justify-content:center; padding-top: .75rem; }
.code { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Courier New", monospace; }
</style>
