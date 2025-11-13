<!-- pages/documentos.vue -->
<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue'

definePageMeta({ layout: 'admin' })

/* =======================
 *  Estado de catálogos
 * ======================= */
const tipos    = ref<any[]>([])
const estados  = ref<any[]>([])
const buses    = ref<{id:number; label:string}[]>([])
const usuarios = ref<{id:number; label:string}[]>([])

/* =======================
 *  Lista + paginación
 * ======================= */
const items       = ref<any[]>([])
const listLoading = ref(false)
const listError   = ref('')

const page     = ref(1)
const pageSize = ref(15)                       // tamaño por página (editable)
const total    = ref<number | null>(null)      // total conocido (si el backend lo entrega)
const hasMore  = ref(false)                    // para backends sin total

// Cursor (nextPageToken) si el backend lo usa
const usingCursor   = ref(false)
const nextTokens    = ref<Record<number, string | null>>({}) // token para ir a la página n
const currentToken  = ref<string | null>(null)               // token usado para la página actual

/* =======================
 *  UI global
 * ======================= */
const mensaje  = ref<string | null>(null)
const errorMsg = ref<string | null>(null)

/* =======================
 *  Filtros de encabezado
 * ======================= */
const search          = ref('')               // texto libre
const filterCategoria = ref<string | ''>('')  // categoría o ''
const filterTipo      = ref<number | ''>('')  // id o ''
const filterEstado    = ref<number | ''>('')  // id o ''

// combos dependientes en header
const headerCategorias = computed(() => {
  const set = new Set<string>()
  for (const t of tipos.value) if (t?.categoria) set.add(String(t.categoria))
  return Array.from(set).sort()
})
const headerTiposFiltrados = computed(() => {
  if (!filterCategoria.value) return tipos.value
  return tipos.value.filter(t => t.categoria === filterCategoria.value)
})

/* =======================
 *  Modal (crear)
 * ======================= */
const showForm          = ref(false)
const file              = ref<File | null>(null)
const selectedCategoria = ref<string | null>(null)
const selectedTipo      = ref<number | null>(null)
const selectedEstado    = ref<number | null>(null)
const fechaCaducidad    = ref<string | null>(null)

const idBus           = ref<number | null>(null)
const idUsuario       = ref<number | null>(null)
const idIncidente     = ref<number | null>(null)
const idMantenimiento = ref<number | null>(null)

const loading  = ref(false)
const progress = ref(0)

const TIPOS_CON_CADUCIDAD = new Set<string>([
  'permiso de circulación',
  'revisión técnica',
  'póliza soap',
  'licencia de conducir',
  'certificado médico'
])

const tipoSel      = computed(() => tipos.value.find(t => t.id_tipo_documento === selectedTipo.value))
const categoriaSel = computed(() => (tipoSel.value?.categoria || '').toLowerCase())

const requiereBus           = computed(() => categoriaSel.value === 'vehículo')
const requiereUsuario       = computed(() => categoriaSel.value === 'conductor')
const requiereIncidente     = computed(() => categoriaSel.value === 'incidente')
const requiereMantenimiento = computed(() => categoriaSel.value === 'mantenimiento')
const requiereCaducidad     = computed(() => TIPOS_CON_CADUCIDAD.has((tipoSel.value?.nombre_tipo || '').trim().toLowerCase()))

// opciones para el modal
const categorias = computed(() => {
  const set = new Set<string>()
  for (const t of tipos.value) if (t?.categoria) set.add(String(t.categoria))
  return Array.from(set).sort()
})
const tiposFiltrados = computed(() => {
  if (!selectedCategoria.value) return tipos.value
  return tipos.value.filter(t => t.categoria === selectedCategoria.value)
})

// reset al cambiar categoría del modal
watch(selectedCategoria, () => {
  selectedTipo.value = null
  fechaCaducidad.value = null
  idBus.value = idUsuario.value = idIncidente.value = idMantenimiento.value = null
  incQuery.value = ''; incOpts.value = []; idIncidente.value = null
  mantQuery.value = ''; mantOpts.value = []; idMantenimiento.value = null
})

/* =======================
 *  Carga inicial
 * ======================= */
onMounted(async () => {
  try {
    const data = await $fetch<{tipos:any[]; estados:any[]; buses:any[]; usuarios:any[]}>('/api/documentos/catalogos', {
      headers: { 'Cache-Control': 'no-store' }
    })
    tipos.value    = data.tipos
    estados.value  = data.estados
    buses.value    = data.buses
    usuarios.value = data.usuarios
  } catch (e:any) {
    listError.value = e?.message || 'Error al cargar catálogos'
  }
  await cargarLista()
})

/* =======================
 *  File + helpers upload
 * ======================= */
function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  file.value = input.files?.[0] ?? null
}
async function createPresigned(f: File) {
  return await $fetch<{ uploadUrl: string; key: string }>('/api/documentos/upload-url', {
    method: 'POST',
    body: { filename: f.name }
  })
}
async function putWithProgress(url: string, f: File) {
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress.value = Math.round((e.loaded / e.total) * 100)
    }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('Error al subir a S3')))
    xhr.onerror = () => reject(new Error('Error de red'))
    xhr.send(f)
  })
}

/* =======================
 *  Guardar
 * ======================= */
function validate(): string | null {
  if (!file.value) return 'Selecciona un archivo'
  if (!selectedTipo.value) return 'Selecciona el tipo de documento'
  if (!selectedEstado.value) return 'Selecciona el estado del documento'
  if (requiereCaducidad.value && !fechaCaducidad.value) return 'Este tipo requiere fecha de caducidad'
  if (requiereBus.value && !idBus.value) return 'Selecciona el bus'
  if (requiereUsuario.value && !idUsuario.value) return 'Selecciona el conductor'
  if (requiereIncidente.value && !idIncidente.value) return 'Selecciona el incidente'
  if (requiereMantenimiento.value && !idMantenimiento.value) return 'Selecciona el mantenimiento'
  return null
}

async function onSubmit() {
  const err = validate()
  errorMsg.value = err
  if (err || !file.value) return

  try {
    loading.value = true
    progress.value = 0
    const { uploadUrl, key } = await createPresigned(file.value)
    await putWithProgress(uploadUrl, file.value)

    const payload:any = {
      nombre_archivo: file.value.name,
      ruta: key,
      id_tipo_documento: selectedTipo.value,
      id_estado_documento: selectedEstado.value,
      tamano: Number((file.value.size / 1024 / 1024).toFixed(2))
    }
    if (requiereCaducidad.value && fechaCaducidad.value) payload.fecha_caducidad = fechaCaducidad.value
    if (requiereBus.value)          payload.id_bus = idBus.value
    if (requiereUsuario.value)      payload.id_usuario = idUsuario.value
    if (requiereIncidente.value && idIncidente.value)           payload.id_incidente = idIncidente.value
    if (requiereMantenimiento.value && idMantenimiento.value)   payload.id_mantenimiento = idMantenimiento.value

    const res = await $fetch<{ok:boolean; documento:any}>('/api/documentos', { method:'POST', body: payload })
    mensaje.value = `Documento registrado (ID ${res.documento.id_documento}).`

    resetForm()
    // volvemos a la primera página para ver el nuevo arriba
    resetPagination()
    await cargarLista()
    showForm.value = false
  } catch (e:any) {
    errorMsg.value = e?.data?.message || e?.message || 'Error al subir/guardar documento'
  } finally {
    loading.value = false
  }
}

function resetForm() {
  file.value = null
  selectedCategoria.value = null
  selectedTipo.value = null
  selectedEstado.value = null
  fechaCaducidad.value = null
  idBus.value = idUsuario.value = idIncidente.value = idMantenimiento.value = null
  progress.value = 0
  errorMsg.value = null
  incQuery.value = ''; incOpts.value = []
  mantQuery.value = ''; mantOpts.value = []
}

/* =======================
 *  Lista (debounce + normalización)
 * ======================= */
function resetPagination() {
  page.value = 1
  total.value = null
  hasMore.value = false
  usingCursor.value = false
  nextTokens.value = {}
  currentToken.value = null
}

let debounceTimer:any = null
function debouncedLoad(reset = false) {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    if (reset) resetPagination()
    cargarLista()
  }, 250)
}
// filtros: resetean página y tokens
watch([search, filterTipo, filterEstado], () => debouncedLoad(true))
watch(filterCategoria, () => { filterTipo.value = ''; debouncedLoad(true) })
// cambio de pageSize también resetea
watch(pageSize, () => debouncedLoad(true))

async function cargarLista() {
  listLoading.value = true
  try {
    const p1 = Number(page.value)                 // 1-based
    const sz = Number(pageSize.value) || 15
    const offset = (p1 - 1) * sz

    // si usamos cursor y tenemos token para esta página, úsalo
    const pageToken = usingCursor.value ? (nextTokens.value[p1] ?? null) : null
    currentToken.value = pageToken

    const r = await $fetch<{
      items:any[]
      total?: number
      count?: number
      totalCount?: number
      page?: number
      pageIndex?: number
      nextPageToken?: string
      hasMore?: boolean
    }>('/api/documentos', {
      headers: { 'Cache-Control': 'no-store' },
      query: {
        q: search.value || undefined,
        id_tipo_documento:   filterTipo.value   || undefined,
        id_estado_documento: filterEstado.value || undefined,
        categoria: filterCategoria.value || undefined,
        sortBy: 'fecha_creacion',
        sortOrder: 'desc',

        // variantes comunes
        page: p1,                   // 1-based
        pageIndex: p1 - 1,          // 0-based
        page_size: sz,
        pageSize: sz,
        limit: sz,
        offset,

        // cursor
        pageToken: pageToken || undefined
      }
    })

    items.value = (r.items || []).map(d => ({ ...d, tamano: d.tamano == null ? null : Number(d.tamano) }))

    // normalizar total
    total.value = (r.total ?? r.count ?? r.totalCount ?? null)

    // ¿el backend usa cursor?
    if (r.nextPageToken) {
      usingCursor.value = true
      // guardamos el token de la próxima página
      nextTokens.value[p1 + 1] = r.nextPageToken
    }

    if (total.value != null) {
      // total conocido
      hasMore.value = (p1 * sz) < total.value
    } else if (typeof r.hasMore === 'boolean') {
      hasMore.value = r.hasMore
    } else if (usingCursor.value) {
      // si hay cursor, hay "más" cuando existe un token para la siguiente
      hasMore.value = Boolean(nextTokens.value[p1 + 1])
    } else {
      // fallback: si vinieron exactamente 'sz' items, asumimos que hay más
      hasMore.value = items.value.length === sz
    }
  } catch (e:any) {
    listError.value = e?.message || 'Error al cargar lista'
  } finally {
    listLoading.value = false
  }
}

/* =======================
 *  Paginación helpers
 * ======================= */
const totalPages = computed(() => {
  if (total.value == null) return null
  return Math.max(1, Math.ceil(total.value / pageSize.value))
})
function prevPage() {
  if (page.value > 1) {
    page.value--
    cargarLista()
  }
}
function nextPage() {
  if (totalPages.value != null) {
    if (page.value < totalPages.value) {
      page.value++
      cargarLista()
    }
  } else if (hasMore.value) {
    page.value++
    cargarLista()
  }
}

/* =======================
 *  Pickers: Incidente/Mant.
 * ======================= */
type PickOpt = { id:number; label:string }

const incQuery    = ref('')
const incOpts     = ref<PickOpt[]>([])
const incLoading  = ref(false)
const mantQuery   = ref('')
const mantOpts    = ref<PickOpt[]>([])
const mantLoading = ref(false)

let incTimer:any = null
let mantTimer:any = null
function debounce(fn:()=>void, ms=250){ return setTimeout(fn, ms) }

async function fetchIncidentes(q:string){
  incLoading.value = true
  try{
    const res = await $fetch<{items:PickOpt[]}>('/api/incidentes/picker', { query:{ q, limit: 10 } })
      .catch(async () => await $fetch<{items:any[]}>('/api/incidentes', { query:{ q, pageSize:10 } }))
    const arr = Array.isArray(res.items) ? res.items : []
    incOpts.value = arr.map((x:any)=>({
      id: Number(x.id ?? x.id_incidente ?? x.value),
      label: String(x.label ?? x.titulo ?? x.descripcion ?? `Incidente #${x.id ?? x.id_incidente}`)
    }))
  } finally {
    incLoading.value = false
  }
}
async function fetchMants(q:string){
  mantLoading.value = true
  try{
    const res = await $fetch<{items:PickOpt[]}>('/api/mantenimientos/picker', { query:{ q, limit: 10 } })
      .catch(async () => await $fetch<{items:any[]}>('/api/mantenimientos', { query:{ q, pageSize:10 } }))
    const arr = Array.isArray(res.items) ? res.items : []
    mantOpts.value = arr.map((x:any)=>({
      id: Number(x.id ?? x.id_mantenimiento ?? x.value),
      label: String(x.label ?? x.titulo ?? x.descripcion ?? `Mantenimiento #${x.id ?? x.id_mantenimiento}`)
    }))
  } finally {
    mantLoading.value = false
  }
}

watch(incQuery,  (val)=>{ clearTimeout(incTimer);  incTimer  = debounce(()=>fetchIncidentes(val), 250) })
watch(mantQuery, (val)=>{ clearTimeout(mantTimer); mantTimer = debounce(()=>fetchMants(val), 250) })
watch(requiereIncidente,     (on)=>{ if(on && !incOpts.value.length)  fetchIncidentes('') })
watch(requiereMantenimiento,  (on)=>{ if(on && !mantOpts.value.length) fetchMants('') })

function pickIncidente(opt:PickOpt){ idIncidente.value = opt.id; incQuery.value = opt.label }
function clearIncidente(){ idIncidente.value = null; incQuery.value = '' }
function pickMant(opt:PickOpt){ idMantenimiento.value = opt.id; mantQuery.value = opt.label }
function clearMant(){ idMantenimiento.value = null; mantQuery.value = '' }

/* =======================
 *  Ver documento
 * ======================= */
async function verDoc(key: string, inline = true) {
  try {
    const { url } = await $fetch<{ url: string }>('/api/documentos/doc-url', {
      method: 'POST',
      body: { key, inline },
    })
    window.open(url, '_blank')
  } catch (e: any) {
    alert(e?.data?.message || e?.message || 'No se pudo abrir el documento')
  }
}
</script>

<template>
  <div class="grid gap-4">
    <!-- Card: Header -->
    <div class="card">
      <h2 class="title">Documentos</h2>

      <div class="filters">
        <div>
          <label class="label">Buscar</label>
          <input class="input" v-model="search" placeholder="Nombre o ruta…" type="text" />
        </div>

        <div>
          <label class="label">Categoría</label>
          <select class="input" v-model="filterCategoria">
            <option :value="''">Todas</option>
            <option v-for="c in headerCategorias" :key="c" :value="c">{{ c }}</option>
          </select>
        </div>

        <div>
          <label class="label">Tipo</label>
          <select class="input" v-model.number="filterTipo">
            <option :value="''">Todos</option>
            <option v-for="t in headerTiposFiltrados" :key="t.id_tipo_documento" :value="t.id_tipo_documento" :title="t.categoria || ''">
              {{ t.nombre_tipo }}
            </option>
          </select>
        </div>

        <div>
          <label class="label">Estado</label>
          <select class="input" v-model.number="filterEstado">
            <option :value="''">Todos</option>
            <option v-for="e in estados" :key="e.id_estado_documento" :value="e.id_estado_documento">
              {{ e.nombre_estado }}
            </option>
          </select>
        </div>

        <div class="filters__cta">
          <button class="btn" @click="showForm = true">+ Nuevo Documento</button>
        </div>
      </div>

      <p v-if="mensaje" class="ok mt-2">✅ {{ mensaje }}</p>
      <p v-if="listError" class="error mt-2">⚠️ {{ listError }}</p>
    </div>

    <!-- Card: Tabla -->
    <div class="card">
      <div class="table-head">
        <h3 class="text-lg font-semibold">Listado</h3>
        <div class="pagesize">
          <label>Tamaño</label>
          <select class="input" v-model.number="pageSize">
            <option :value="15">15</option>
            <option :value="30">30</option>
            <option :value="50">50</option>
          </select>
        </div>
      </div>

      <table class="table">
        <thead>
          <tr>
            <th class="w-14">#</th>
            <th>Nombre</th>
            <th>Tipo</th>
            <th>Estado</th>
            <th>Caducidad</th>
            <th>Ruta</th>
            <th class="w-40"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="listLoading"><td colspan="7" class="center">Cargando…</td></tr>
          <tr v-else-if="!items.length"><td colspan="7" class="center muted">Sin documentos</td></tr>
          <tr v-else v-for="d in items" :key="d.id_documento">
            <td>{{ d.id_documento }}</td>
            <td class="break-words">{{ d.nombre_archivo }}</td>
            <td>{{ d.tipo?.nombre_tipo || '—' }}</td>
            <td>{{ d.estado?.nombre_estado || '—' }}</td>
            <td>{{ d.fecha_caducidad ? (new Date(d.fecha_caducidad).toISOString().slice(0,10)) : '—' }}</td>
            <td class="truncate">{{ d.ruta }}</td>
            <td class="rowactions">
              <button class="row-action" @click="verDoc(d.ruta, true)"  title="Ver">👁</button>
              <button class="row-action" @click="verDoc(d.ruta, false)" title="Descargar">⬇️</button>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Paginación -->
      <div class="pager">
        <div class="pager-info">
          <template v-if="total !== null">
            <span>
              Página <strong>{{ page }}</strong> de <strong>{{ Math.max(1, Math.ceil(total / pageSize)) }}</strong>
              · Mostrando {{ items.length }} de {{ total }} ({{ pageSize }} por página)
            </span>
          </template>
          <template v-else>
            <span>
              Página <strong>{{ page }}</strong> · Mostrando {{ items.length }} ({{ pageSize }} por página)
            </span>
          </template>
        </div>
        <div class="pager-actions">
          <button class="row-action" @click="prevPage" :disabled="page<=1">◄ Anterior</button>
          <button
            class="row-action"
            @click="nextPage"
            :disabled="totalPages ? page>=totalPages : !hasMore"
          >
            Siguiente ►
          </button>
        </div>
      </div>
    </div>

    <!-- Modal: Crear documento -->
    <div v-if="showForm" class="backdrop" @keydown.esc="showForm=false">
      <div class="card modal">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-lg font-semibold">Nuevo Documento</h3>
          <button class="row-action" @click="showForm=false">✖</button>
        </div>

        <form @submit.prevent="onSubmit" class="space-y-4">
          <div>
            <label class="label">Archivo *</label>
            <input
              type="file"
              @change="onFileChange"
              class="input"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt"
            />
            <p v-if="file" class="text-xs text-gray-500 mt-1">
              Tamaño: {{ (file.size / 1024 / 1024).toFixed(2) }} MB
            </p>
          </div>

          <div class="grid md:grid-cols-3 gap-4">
            <div>
              <label class="label">Categoría</label>
              <select v-model="selectedCategoria" class="input">
                <option :value="null">Todas</option>
                <option v-for="c in categorias" :key="c" :value="c">{{ c }}</option>
              </select>
            </div>

            <div>
              <label class="label">Tipo de documento *</label>
              <select v-model="selectedTipo" class="input">
                <option :value="null" disabled>-- Selecciona --</option>
                <option v-for="t in tiposFiltrados" :key="t.id_tipo_documento" :value="t.id_tipo_documento">
                  {{ t.nombre_tipo }}
                </option>
              </select>
            </div>

            <div>
              <label class="label">Estado *</label>
              <select v-model="selectedEstado" class="input">
                <option :value="null" disabled>-- Selecciona --</option>
                <option v-for="e in estados" :key="e.id_estado_documento" :value="e.id_estado_documento">
                  {{ e.nombre_estado }}
                </option>
              </select>
            </div>
          </div>

          <div v-if="requiereCaducidad">
            <label class="label">Fecha de caducidad *</label>
            <input type="date" v-model="fechaCaducidad" class="input" />
          </div>

          <div v-if="requiereBus">
            <label class="label">Bus *</label>
            <select v-model="idBus" class="input">
              <option :value="null" disabled>-- Selecciona un bus --</option>
              <option v-for="b in buses" :key="b.id" :value="b.id">{{ b.label }}</option>
            </select>
          </div>

          <div v-if="requiereUsuario">
            <label class="label">Conductor *</label>
            <select v-model="idUsuario" class="input">
              <option :value="null" disabled>-- Selecciona un conductor --</option>
              <option v-for="u in usuarios" :key="u.id" :value="u.id">{{ u.label }}</option>
            </select>
          </div>

          <!-- Picker Incidente -->
          <div v-if="requiereIncidente">
            <label class="label">Incidente *</label>
            <div class="picker">
              <input
                class="input"
                v-model="incQuery"
                placeholder="Buscar por título, descripción…"
                @focus="!incOpts.length && fetchIncidentes('')"
              />
              <button type="button" class="row-action" v-if="idIncidente" @click="clearIncidente" title="Limpiar">✖</button>
            </div>
            <div class="dropdown" v-if="incQuery !== '' || incOpts.length">
              <div v-if="incLoading" class="dropdown-item muted">Buscando…</div>
              <template v-else>
                <button
                  v-for="o in incOpts"
                  :key="o.id"
                  type="button"
                  class="dropdown-item"
                  @click="pickIncidente(o)"
                >
                  {{ o.label }} <span class="muted">(#{{ o.id }})</span>
                </button>
                <div v-if="!incOpts.length" class="dropdown-item muted">Sin resultados</div>
              </template>
            </div>
            <p v-if="idIncidente" class="hint">Seleccionado: #{{ idIncidente }}</p>
          </div>

          <!-- Picker Mantenimiento -->
          <div v-if="requiereMantenimiento">
            <label class="label">Mantenimiento *</label>
            <div class="picker">
              <input
                class="input"
                v-model="mantQuery"
                placeholder="Buscar por título, descripción…"
                @focus="!mantOpts.length && fetchMants('')"
              />
              <button type="button" class="row-action" v-if="idMantenimiento" @click="clearMant" title="Limpiar">✖</button>
            </div>
            <div class="dropdown" v-if="mantQuery !== '' || mantOpts.length">
              <div v-if="mantLoading" class="dropdown-item muted">Buscando…</div>
              <template v-else>
                <button
                  v-for="o in mantOpts"
                  :key="o.id"
                  type="button"
                  class="dropdown-item"
                  @click="pickMant(o)"
                >
                  {{ o.label }} <span class="muted">(#{{ o.id }})</span>
                </button>
                <div v-if="!mantOpts.length" class="dropdown-item muted">Sin resultados</div>
              </template>
            </div>
            <p v-if="idMantenimiento" class="hint">Seleccionado: #{{ idMantenimiento }}</p>
          </div>

          <p v-if="errorMsg" class="error">⚠️ {{ errorMsg }}</p>

          <div v-if="progress > 0 && loading" class="w-full bg-gray-200 rounded h-2 overflow-hidden">
            <div class="bg-black h-2 transition-all" :style="{ width: progress + '%' }"></div>
          </div>

          <div class="flex justify-end gap-2">
            <button type="button" class="row-action" @click="showForm=false">Cancelar</button>
            <button :disabled="loading" class="btn">{{ loading ? 'Procesando…' : 'Guardar' }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.card{background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:1rem}
.title{font-size:1.25rem;font-weight:700;margin:0 0 .75rem}
.filters{
  display:grid;
  grid-template-columns: 1fr 1fr 1fr 1fr auto; /* Buscar, Categoría, Tipo, Estado, CTA */
  gap:1rem;
  align-items:end;
}
.filters__cta{display:flex;align-items:end;justify-content:end}
.label{font-size:.85rem;font-weight:600;color:#4b5563;margin-bottom:.35rem;display:block}
.input{width:100%;border:1px solid #e5e7eb;border-radius:10px;padding:.55rem .75rem;outline:none}
.input:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.25)}
.btn{background:#2563eb;color:#fff;border:none;border-radius:10px;padding:.7rem 1rem;font-weight:600;cursor:pointer}
.btn:hover{background:#1d4ed8}
.btn:disabled{opacity:.6;cursor:not-allowed}

.table-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:.5rem}
.pagesize{display:flex;gap:.5rem;align-items:center}
.pagesize label{font-size:.9rem;color:#374151}

.table{width:100%;border-collapse:separate;border-spacing:0}
.table thead th{background:#f3f4f6;color:#374151;text-align:left;padding:.65rem .75rem;font-weight:700}
.table tbody td{border-top:1px solid #e5e7eb;padding:.65rem .75rem;font-size:.92rem;vertical-align:top}
.truncate{max-width:360px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.center{text-align:center}
.muted{color:#6b7280}

.rowactions{display:flex;gap:.4rem;justify-content:flex-end}
.row-action{background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:.25rem .5rem;cursor:pointer}
.row-action:hover{background:#eef2ff}

.modal{width:min(780px,92vw)}
.backdrop{position:fixed;inset:0;background:rgba(0,0,0,.4);display:grid;place-items:center;z-index:50}
.error{color:#dc2626}
.ok{color:#059669}

/* Picker */
.picker{display:flex;gap:.4rem;align-items:center}
.dropdown{
  border:1px solid #e5e7eb;border-radius:10px;margin-top:.35rem;max-height:220px;overflow:auto;background:#fff
}
.dropdown-item{
  display:flex;justify-content:space-between;gap:.5rem;width:100%;text-align:left;
  padding:.45rem .65rem;border:0;background:transparent;cursor:pointer
}
.dropdown-item:hover{background:#f3f4f6}
.hint{margin-top:.25rem;color:#374151;font-size:.85rem}

/* Pager */
.pager{
  display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:.75rem;flex-wrap:wrap
}
.pager-info{color:#374151;font-size:.92rem}
.pager-actions{display:flex;gap:.5rem}
.pager .row-action[disabled]{opacity:.5;cursor:not-allowed}
</style>
