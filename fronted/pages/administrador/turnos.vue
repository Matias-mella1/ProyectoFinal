<!-- pages/turnos.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'

definePageMeta({ layout: 'admin' })

type Turno = {
  id: number
  usuarioId: number
  usuarioNombre: string
  busId: number
  busLabel: string
  inicio: string | Date
  fin: string | Date
  estado: string
  titulo: string
  descripcion: string
}

const from = ref('')
const to = ref('')
const qUsuario = ref('')
const loading = ref(false)
const items = ref<Turno[]>([])
const errorMsg = ref('')

async function loadTurnos () {
  loading.value = true
  errorMsg.value = ''
  try {
    const query: any = {}
    if (from.value) query.from = from.value
    if (to.value)   query.to   = to.value
    const r = await $fetch<{ items: Turno[] }>('/api/turnos', {
      query,
      headers: { 'Cache-Control': 'no-store' }
    })
    items.value = r.items || []
  } catch (e:any) {
    errorMsg.value = e?.data?.message || e?.message || 'Error cargando turnos'
  } finally {
    loading.value = false
  }
}
onMounted(loadTurnos)

const grupos = computed(() => {
  let rows = items.value
  if (qUsuario.value.trim()) {
    const q = qUsuario.value.trim().toLowerCase()
    rows = rows.filter(t => (t.usuarioNombre || '').toLowerCase().includes(q))
  }
  const map = new Map<number, { usuarioId:number; usuarioNombre:string; turnos:Turno[] }>()
  for (const t of rows) {
    if (!map.has(t.usuarioId)) map.set(t.usuarioId, { usuarioId:t.usuarioId, usuarioNombre:t.usuarioNombre, turnos:[] })
    map.get(t.usuarioId)!.turnos.push(t)
  }
  const list = Array.from(map.values()).sort((a,b)=>a.usuarioNombre.localeCompare(b.usuarioNombre,'es'))
  for (const g of list) g.turnos.sort((a,b)=>new Date(b.inicio).getTime()-new Date(a.inicio).getTime())
  return list
})

const open = ref<Record<number, boolean>>({})
function toggle(id:number){ open.value[id] = !open.value[id] }
</script>

<template>
  <div class="grid gap-4">
    <!-- Header / filtros -->
    <div class="card">
      <h2 class="title">Turnos por Conductor</h2>

      <div class="filters">
        <div>
          <label class="label">Conductor</label>
          <input class="input" placeholder="Nombre del conductor" v-model="qUsuario" />
        </div>
        <div>
          <label class="label">Desde</label>
          <input class="input" type="datetime-local" v-model="from" />
        </div>
        <div>
          <label class="label">Hasta</label>
          <input class="input" type="datetime-local" v-model="to" />
        </div>
        <div class="filters__cta">
          <button class="btn" @click="loadTurnos">Recargar</button>
        </div>
      </div>

      <p v-if="errorMsg" class="error mt">⚠️ {{ errorMsg }}</p>
    </div>

    <!-- Lista / grupos -->
    <div class="card" v-if="loading">
      <div class="skeleton" />
      <div class="skeleton" />
      <div class="skeleton" />
    </div>

    <div class="card" v-else>
      <template v-if="grupos.length">
        <div v-for="g in grupos" :key="g.usuarioId" class="group-card">
          <div class="group-head" @click="toggle(g.usuarioId)">
            <div class="group-title">
              <strong>{{ g.usuarioNombre }}</strong>
              <span class="badge">{{ g.turnos.length }} turno(s)</span>
            </div>
            <button class="row-action" :title="open[g.usuarioId] ? 'Ocultar' : 'Mostrar'">
              {{ open[g.usuarioId] ? '▼' : '►' }}
            </button>
          </div>

          <div v-show="open[g.usuarioId] !== false" class="group-body">
            <table class="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Bus</th>
                  <th>Inicio</th>
                  <th>Fin</th>
                  <th>Estado</th>
                  <th>Título</th>
                </tr>
              </thead>
              <tbody v-if="g.turnos.length">
                <tr v-for="t in g.turnos" :key="t.id">
                  <td>{{ t.id }}</td>
                  <td>{{ t.busLabel }}</td>
                  <td>{{ new Date(t.inicio).toLocaleString() }}</td>
                  <td>{{ new Date(t.fin).toLocaleString() }}</td>
                  <td>{{ t.estado }}</td>
                  <td class="truncate">{{ t.titulo || '-' }}</td>
                </tr>
              </tbody>
              <tbody v-else>
                <tr><td colspan="6"><div class="empty">Sin turnos</div></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>

      <template v-else>
        <div class="empty">No hay turnos para mostrar.</div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.grid{display:grid}
.card{background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:1rem}
.title{font-size:1.25rem;font-weight:700;margin:0 0 .75rem}

/* Filtros */
.filters{display:grid;grid-template-columns:1fr 1fr 1fr 140px;gap:1rem;align-items:end}
.filters__cta{display:flex;justify-content:flex-end}
.label{font-size:.85rem;font-weight:600;color:#4b5563;margin-bottom:.35rem;display:block}
.input{width:100%;border:1px solid #e5e7eb;border-radius:10px;padding:.55rem .75rem;outline:none}
.input:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.25)}
.mt{margin-top:.5rem}

/* Tabla */
.table{width:100%;border-collapse:separate;border-spacing:0}
.table thead th{background:#f3f4f6;color:#374151;text-align:left;padding:.6rem .75rem;font-weight:700}
.table tbody td{border-top:1px solid #e5e7eb;padding:.6rem .75rem;font-size:.93rem;vertical-align:top}
.truncate{max-width:360px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.empty{padding:.75rem;color:#6b7280;text-align:center}

/* Grupo */
.group-card{border:1px solid #e5e7eb;border-radius:12px;margin-bottom:.85rem;overflow:hidden}
.group-head{display:flex;justify-content:space-between;align-items:center;padding:.8rem 1rem;background:#f9fafb;cursor:pointer}
.group-title{display:flex;gap:.6rem;align-items:center}
.badge{background:#eef2ff;border:1px solid #dbeafe;color:#1e3a8a;padding:.1rem .5rem;border-radius:999px;font-size:.75rem}
.group-body{padding:.5rem 1rem 1rem}

/* Botones */
.btn{background:#2563eb;color:#fff;border:none;border-radius:10px;padding:.6rem 1rem;font-weight:600;cursor:pointer}
.btn:hover{background:#1d4ed8}
.row-action{background:#f3f4f6;border:1px solid #e5e7eb;border-radius:8px;padding:.25rem .55rem;cursor:pointer}
.row-action:hover{background:#e5e7eb}

/* Loading */
.skeleton{height:36px;background:linear-gradient(90deg,#eee,#f5f5f5,#eee);border-radius:8px;margin:.45rem 0;animation:sh 1.2s infinite}
@keyframes sh{0%{background-position:-200px 0}100%{background-position:200px 0}}

/* Mensajes */
.error{color:#dc2626}
</style>
