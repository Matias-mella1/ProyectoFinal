<script setup lang="ts">
import { reactive, watchEffect, ref } from 'vue'

type Opt = { id:number; nombre:string }

const props = defineProps<{
  initial?: {
    id?: number
    nombre?: string
    descripcion?: string
    costo?: number | string
    id_estado_repuesto?: number | null
    id_tipo_repuesto?: number | null
    id_proveedor?: number | null
  }
  estados: Opt[]
  tipos: Opt[]
  proveedores: Opt[]
}>()

const emit = defineEmits<{
  (e:'save', payload:{
    id?: number
    nombre: string
    descripcion?: string
    costo: number | string
    id_estado_repuesto: number
    id_tipo_repuesto: number
    id_proveedor: number
  }): void
  (e:'cancel'): void
}>()

const form = reactive({
  id: props.initial?.id ?? undefined as number | undefined,
  nombre: props.initial?.nombre ?? '',
  descripcion: props.initial?.descripcion ?? '',
  costo: props.initial?.costo ?? '' as number | string,
  id_estado_repuesto: props.initial?.id_estado_repuesto ?? null as number | null,
  id_tipo_repuesto: props.initial?.id_tipo_repuesto ?? null as number | null,
  id_proveedor: props.initial?.id_proveedor ?? null as number | null,
})

const error = ref('')

watchEffect(()=>{
  form.id = props.initial?.id ?? undefined
  form.nombre = props.initial?.nombre ?? ''
  form.descripcion = props.initial?.descripcion ?? ''
  form.costo = props.initial?.costo ?? ''
  form.id_estado_repuesto = props.initial?.id_estado_repuesto ?? null
  form.id_tipo_repuesto = props.initial?.id_tipo_repuesto ?? null
  form.id_proveedor = props.initial?.id_proveedor ?? null
  error.value = ''
})

function validate(): string | null {
  if (!form.nombre.trim()) return 'Debes ingresar el Nombre.'
  const costoNum = Number(form.costo)
  if (!Number.isFinite(costoNum) || costoNum < 0) return 'Costo inválido (>= 0).'
  if (!form.id_estado_repuesto) return 'Selecciona un Estado.'
  if (!form.id_tipo_repuesto) return 'Selecciona un Tipo.'
  if (!form.id_proveedor) return 'Selecciona un Proveedor.'
  return null
}

function onSave() {
  const err = validate()
  if (err) { error.value = err; return }
  emit('save', {
    id: form.id ?? undefined,
    nombre: form.nombre.trim(),
    descripcion: form.descripcion?.trim() || undefined,
    costo: Number(form.costo),
    id_estado_repuesto: Number(form.id_estado_repuesto),
    id_tipo_repuesto: Number(form.id_tipo_repuesto),
    id_proveedor: Number(form.id_proveedor),
  })
}
</script>

<template>
  <form @submit.prevent="onSave">
    <div class="grid" style="grid-template-columns:1fr 1fr; gap:1rem">
      <div class="span-2">
        <label class="label">Nombre *</label>
        <input class="input" v-model="form.nombre" placeholder="Ej: Filtro de aceite" />
      </div>

      <div>
        <label class="label">Estado *</label>
        <select class="input" v-model.number="form.id_estado_repuesto">
          <option :value="null" disabled>Selecciona…</option>
          <option v-for="s in estados" :key="s.id" :value="s.id">{{ s.nombre }}</option>
        </select>
      </div>

      <div>
        <label class="label">Tipo *</label>
        <select class="input" v-model.number="form.id_tipo_repuesto">
          <option :value="null" disabled>Selecciona…</option>
          <option v-for="t in tipos" :key="t.id" :value="t.id">{{ t.nombre }}</option>
        </select>
      </div>

      <div>
        <label class="label">Proveedor *</label>
        <select class="input" v-model.number="form.id_proveedor">
          <option :value="null" disabled>Selecciona…</option>
          <option v-for="p in proveedores" :key="p.id" :value="p.id">{{ p.nombre }}</option>
        </select>
      </div>

      <div>
        <label class="label">Costo *</label>
        <input class="input" type="number" min="0" step="1" v-model="form.costo" placeholder="0" />
      </div>

      <div class="span-2">
        <label class="label">Descripción</label>
        <textarea class="input" rows="4" v-model="form.descripcion" placeholder="Detalle, compatibilidad, etc."></textarea>
      </div>

      <p v-if="error" class="error span-2">⚠️ {{ error }}</p>

      <div class="actions span-2">
        <button type="button" class="row-action" @click="$emit('cancel')">✖ Cancelar</button>
        <button type="submit" class="btn">💾 Guardar</button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.label{display:block;font-size:.85rem;color:#4b5563;margin-bottom:.35rem;font-weight:600}
.input, textarea.input, select.input{width:100%;border:1px solid #e5e7eb;border-radius:10px;padding:.5rem .75rem;outline:none}
.input:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.25)}
.grid{display:grid}
.span-2{grid-column:span 2 / span 2}
.actions{display:flex;gap:.5rem;justify-content:flex-end;margin-top:.5rem}
.row-action{background:#f3f4f6;border:1px solid #e5e7eb;border-radius:8px;padding:.5rem .9rem;cursor:pointer;font-weight:600}
.btn{background:#2563eb;color:#fff;border:none;border-radius:10px;padding:.55rem .9rem;font-weight:600;cursor:pointer}
.btn:hover{background:#1d4ed8}
.error{color:#dc2626;margin-top:.5rem}
</style>
