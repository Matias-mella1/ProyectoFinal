<script setup lang="ts">
import { reactive, watch, ref } from 'vue'

type ProveedorInput = {
  nombre: string
  direccion?: string | undefined
  telefono?: string | undefined
  email?: string | undefined
}

const props = defineProps<{
  // Acepta null en initial para compat, pero normalizamos a string
  initial?: Partial<ProveedorInput> & { id?: number } & {
    direccion?: string | null
    telefono?: string | null
    email?: string | null
  }
}>()

const emit = defineEmits<{
  (e: 'save', value: ProveedorInput & { id?: number }): void
  (e: 'cancel'): void
}>()

const form = reactive<{
  id?: number
  nombre: string
  direccion: string
  telefono: string
  email: string
}>({
  id: props.initial?.id,
  nombre: props.initial?.nombre ?? '',
  direccion: props.initial?.direccion ?? '' , // null -> ''
  telefono: props.initial?.telefono ?? '' ,   // null -> ''
  email: props.initial?.email ?? '' ,         // null -> ''
})

const validationError = ref('')

watch(
  () => props.initial,
  (v) => {
    form.id = v?.id
    form.nombre = v?.nombre ?? ''
    form.direccion = v?.direccion ?? ''  // null -> ''
    form.telefono = v?.telefono ?? ''    // null -> ''
    form.email = v?.email ?? ''          // null -> ''
    validationError.value = ''
  },
  { deep: false }
)

function validate(): string | null {
  if (!form.nombre?.trim()) return 'Debes ingresar el nombre.'
  if (form.email && form.email.length > 100) return 'Email: máx 100 caracteres.'
  if (form.telefono && form.telefono.length > 20) return 'Teléfono: máx 20 caracteres.'
  if (form.direccion && form.direccion.length > 200) return 'Dirección: máx 200 caracteres.'
  return null
}

function onSubmit() {
  const err = validate()
  if (err) {
    validationError.value = err
    return
  }
  // Emitimos undefined para campos vacíos (nunca null)
  emit('save', {
    id: form.id,
    nombre: form.nombre.trim(),
    direccion: form.direccion.trim() ? form.direccion.trim() : undefined,
    telefono: form.telefono.trim() ? form.telefono.trim() : undefined,
    email: form.email.trim() ? form.email.trim() : undefined,
  })
}
</script>

<template>
  <form @submit.prevent="onSubmit">
    <div class="grid" style="grid-template-columns:1fr 1fr; gap:1rem">
      <div class="span-2">
        <label class="label">Nombre *</label>
        <input class="input" v-model="form.nombre" required placeholder="Proveedor S.A." />
      </div>

      <div>
        <label class="label">Teléfono</label>
        <input class="input" v-model="form.telefono" placeholder="+56 9 1234 5678" />
      </div>

      <div>
        <label class="label">Email</label>
        <input class="input" type="email" v-model="form.email" placeholder="contacto@proveedor.cl" />
      </div>

      <div class="span-2">
        <label class="label">Dirección</label>
        <input class="input" v-model="form.direccion" placeholder="Calle 123, Ciudad" />
      </div>

      <p v-if="validationError" class="error span-2">⚠️ {{ validationError }}</p>

      <div class="actions span-2">
        <button type="button" class="row-action" @click="$emit('cancel')">✖ Cancelar</button>
        <button type="submit" class="btn">💾 Guardar</button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.label{display:block;font-size:.85rem;color:#4b5563;margin-bottom:.35rem;font-weight:600}
.input{width:100%;border:1px solid #e5e7eb;border-radius:10px;padding:.5rem .75rem;outline:none}
.input:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.25)}
.grid{display:grid}
.span-2{grid-column:span 2 / span 2}
.actions{display:flex;gap:.5rem;justify-content:flex-end;margin-top:.5rem}
.row-action{background:#f3f4f6;border:1px solid #e5e7eb;border-radius:8px;padding:.5rem .9rem;cursor:pointer;font-weight:600}
.btn{background:#2563eb;color:#fff;border:none;border-radius:10px;padding:.55rem .9rem;font-weight:600;cursor:pointer}
.btn:hover{background:#1d4ed8}
.error{color:#dc2626;margin-top:.5rem}
</style>
