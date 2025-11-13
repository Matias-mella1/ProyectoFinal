<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'

definePageMeta({ layout: 'admin' })

type PickOpt = { id:number; nombre:string; categoria?:string }
type AlertaRow = {
  id_alerta:number
  titulo:string
  descripcion?:string|null
  prioridad?:string|null
  fecha_creacion:string
  estado?: { id_estado_alerta:number; nombre_estado:string }
  tipo?: { id_tipo_alerta:number; nombre_tipo:string; categoria?:string|null }
  bus?: { id_bus:number; patente?:string } | null
  usuario?: { id_usuario:number; nombre?:string; email?:string } | null
  documento?: { id_documento:number; nombre_archivo:string } | null
  incidente?: { id_incidente:number } | null
}

const loading = ref(false)
const errorMsg = ref('')
const mensaje = ref('')

const catalogo = reactive<{ estados:PickOpt[]; tipos:PickOpt[] }>({ estados:[], tipos:[] })

const items = ref<AlertaRow[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(30)

const search = reactive({
  q: '',
  id_estado_alerta: '' as number | '',
  id_tipo_alerta: '' as number | '',
})

async function loadCatalogos() {
  try {
    const res = await $fetch<any>('/api/alertas/catalogos', { headers: { 'Cache-Control': 'no-store' } })
    catalogo.estados = (res?.estados || []).map((e:any) => ({ id: Number(e.id), nombre: String(e.nombre) }))
    catalogo.tipos   = (res?.tipos   || []).map((t:any) => ({ id: Number(t.id), nombre: String(t.nombre), categoria: t.categoria || undefined }))
  } catch (e:any) {
    errorMsg.value = e?.data?.message || e?.message || 'Error cargando catálogos'
  }
}

async function load() {
  loading.value = true
  errorMsg.value = ''
  try {
    const res = await $fetch<{ items:AlertaRow[]; total:number; page:number; pageSize:number }>(
      '/api/alertas',
      {
        query: {
          q: search.q || undefined,
          id_estado_alerta: search.id_estado_alerta || undefined,
          id_tipo_alerta: search.id_tipo_alerta || undefined,
          page: page.value,
          pageSize: pageSize.value,
        },
        headers: { 'Cache-Control': 'no-store' },
      }
    )
    items.value = res.items || []
    total.value = res.total || 0
  } catch (e:any) {
    errorMsg.value = e?.data?.message || e?.message || 'Error cargando alertas'
  } finally {
    loading.value = false
  }
}

async function marcarLeida(row: AlertaRow) {
  try {
    await $fetch(`/api/alertas/${row.id_alerta}`, { method:'PUT', body:{ leer:true } })
    mensaje.value = `Alerta #${row.id_alerta} marcada como leída.`
    await load()
  } catch (e:any) {
    alert(e?.data?.message || e?.message || 'No se pudo marcar como leída')
  }
}

async function eliminar(row: AlertaRow) {
  if (!confirm(`Eliminar alerta #${row.id_alerta}?`)) return
  try {
    await $fetch(`/api/alertas/${row.id_alerta}`, { method:'DELETE' } as any)
    await load()
  } catch (e:any) {
    alert(e?.data?.message || e?.message || 'No se pudo eliminar')
  }
}

async function generar() {
  try {
    await $fetch('/api/alertas/generar', { method:'POST', body:{ diasVentana: 30 } })
    mensaje.value = 'Generación de alertas ejecutada.'
    await load()
  } catch (e:any) {
    alert(e?.data?.message || e?.message || 'No se pudo generar alertas')
  }
}

onMounted(async () => {
  await loadCatalogos()
  await load()
})
</script>

<template>
  <div class="grid" style="gap:1rem">
    <div class="card">
      <h3>Alertas</h3>
      <div class="filters">
        <div>
          <label class="label">Buscar</label>
          <input class="input" v-model="search.q" placeholder="Título o descripción…" @input="load" />
        </div>

        <div>
          <label class="label">Estado</label>
          <select class="input" v-model.number="search.id_estado_alerta" @change="load">
            <option :value="''">Todos</option>
            <option v-for="e in catalogo.estados" :key="e.id" :value="e.id">{{ e.nombre }}</option>
          </select>
        </div>

        <div>
          <label class="label">Tipo</label>
          <select class="input" v-model.number="search.id_tipo_alerta" @change="load">
            <option :value="''">Todos</option>
            <option v-for="t in catalogo.tipos" :key="t.id" :value="t.id">
              {{ t.nombre }}<span v-if="t.categoria"> — {{ t.categoria }}</span>
            </option>
          </select>
        </div>

        <div style="grid-column: -2 / -1; display:flex; align-items:end; justify-content:end; gap:.5rem">
          <button class="row-action" @click="generar">↻ Generar ahora</button>
        </div>
      </div>

      <p v-if="errorMsg" class="error">{{ errorMsg }}</p>
      <p v-if="mensaje" class="ok">{{ mensaje }}</p>
    </div>

    <div class="card">
      <table class="table">
        <thead>
          <tr>
            <th>#</th>
            <th>Título</th>
            <th>Tipo</th>
            <th>Estado</th>
            <th>Prioridad</th>
            <th>Fecha</th>
            <th>Bus</th>
            <th>Usuario</th>
            <th style="width:140px"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading"><td colspan="9" style="text-align:center">Cargando…</td></tr>
          <tr v-else-if="items.length===0"><td colspan="9" style="text-align:center">Sin resultados</td></tr>
          <tr v-else v-for="row in items" :key="row.id_alerta">
            <td>{{ row.id_alerta }}</td>
            <td>
              <div style="font-weight:600">{{ row.titulo }}</div>
              <div style="font-size:.85rem;color:#6b7280;max-width:460px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                {{ row.descripcion || '—' }}
              </div>
            </td>
            <td>{{ row.tipo?.nombre_tipo || '—' }}</td>
            <td>{{ row.estado?.nombre_estado || '—' }}</td>
            <td>{{ row.prioridad || '—' }}</td>
            <td>{{ new Date(row.fecha_creacion).toISOString().slice(0,10) }}</td>
            <td>{{ row.bus?.patente || row.bus?.id_bus || '—' }}</td>
            <td>{{ row.usuario?.nombre || row.usuario?.id_usuario || '—' }}</td>
            <td style="display:flex; gap:.5rem">
              <button class="row-action" title="Marcar leída" @click="marcarLeida(row)">✔ Leer</button>
              <button class="row-action danger" title="Eliminar" @click="eliminar(row)">🗑</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.grid{display:grid}
.card{background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:1rem}
.filters{display:grid;grid-template-columns:repeat(5,1fr);gap:1rem;align-items:end}
.label{font-size:.85rem;font-weight:600;color:#4b5563;margin-bottom:.35rem}
.input,.select{width:100%;border:1px solid #e5e7eb;border-radius:10px;padding:.5rem .75rem}
.input:focus,.select:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.25)}
.table{width:100%;border-collapse:collapse}
.table th,.table td{border-top:1px solid #e5e7eb;padding:.65rem .75rem;font-size:.9rem;vertical-align:top}
.table th{background:#f3f4f6;color:#374151}
.table tr:hover{background:#f9fafb}
.row-action{background:#f3f4f6;border:1px solid #e5e7eb;border-radius:8px;padding:.25rem .5rem;cursor:pointer}
.row-action:hover{background:#e5e7eb}
.row-action.danger:hover{background:#fee2e2}
.error{color:#dc2626;margin-top:.5rem}
.ok{color:#059669;margin-top:.5rem}
</style>
