<template>
  <q-page class="q-pa-md">
    <!-- Barra superior idéntica a Reportes Contables -->
    <div class="row items-center q-col-gutter-md q-mb-md">
      <div class="col-12 col-md">
        <div class="text-h4 text-weight-bold text-primary">Libro Mayor</div>
      </div>
      <div class="col-6 col-md-2">
        <q-input
          v-model="desde"
          type="date"
          label="Desde"
          outlined
          dense
          clearable
        />
      </div>
      <div class="col-6 col-md-2">
        <q-input v-model="hasta" type="date" label="Hasta" outlined dense />
      </div>
      <div class="col-12 col-md-auto">
        <q-btn
          flat
          icon="refresh"
          label="Actualizar"
          no-caps
          color="primary"
          :loading="cargando"
          @click="cargar"
        />
      </div>
    </div>

    <q-separator class="q-mb-md" />

    <!-- Selector de cuenta debajo, ancho y limpio -->
    <div class="row q-mb-md">
      <div class="col-12 col-md-6">
        <q-select
          v-model="cuentaId"
          :options="opcionesFiltradas"
          label="Cuenta"
          outlined
          dense
          clearable
          use-input
          input-debounce="0"
          emit-value
          map-options
          @filter="filtrarCuentas"
        />
      </div>
    </div>

    <!-- Mensaje inicial cuando aún no se elige cuenta -->
    <div v-if="!cuentaSeleccionada" class="text-grey-7 q-mt-sm">
      Seleccione una cuenta para ver su mayor.
    </div>

    <!-- Contenido cuando ya hay una cuenta seleccionada -->
    <template v-else>
      <div class="text-caption text-grey-7 q-mb-sm">
        Cuenta:
        <b>{{ cuentaSeleccionada.codigo }} · {{ cuentaSeleccionada.nombre }}</b>
        · Naturaleza: <b>{{ cuentaSeleccionada.naturaleza }}</b>
      </div>

      <q-markup-table flat bordered dense>
        <thead>
          <tr>
            <th class="text-left">Fecha</th>
            <th class="text-left">Asiento</th>
            <th class="text-left">Descripción</th>
            <th class="text-right">Debe</th>
            <th class="text-right">Haber</th>
            <th class="text-right">Saldo</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in movimientos" :key="m.id_detalle">
            <td class="text-left">{{ m.fecha }}</td>
            <td class="text-left">#{{ m.id_asiento }}</td>
            <td class="text-left">{{ m.descripcion }}</td>
            <td class="text-right">{{ m.debe > 0 ? fmt(m.debe) : "" }}</td>
            <td class="text-right">{{ m.haber > 0 ? fmt(m.haber) : "" }}</td>
            <td class="text-right text-weight-medium">{{ money(m.saldo) }}</td>
          </tr>
          <tr v-if="!movimientos.length">
            <td colspan="6" class="text-center text-grey-6">
              Sin movimientos en el periodo
            </td>
          </tr>
        </tbody>
        <tfoot v-if="movimientos.length">
          <tr class="text-weight-bold bg-grey-2">
            <td colspan="3" class="text-right">TOTALES</td>
            <td class="text-right">{{ fmt(totales.debe) }}</td>
            <td class="text-right">{{ fmt(totales.haber) }}</td>
            <td class="text-right">{{ money(totales.saldo) }}</td>
          </tr>
        </tfoot>
      </q-markup-table>

      <q-banner
        dense
        rounded
        class="q-mt-md text-white"
        :class="totales.saldo >= 0 ? 'bg-positive' : 'bg-warning'"
      >
        Saldo final de {{ cuentaSeleccionada.nombre }}:
        <b>{{ money(totales.saldo) }}</b>
        <span v-if="totales.saldo < 0"> (saldo contrario a su naturaleza)</span>
      </q-banner>
    </template>
  </q-page>
</template>

<script setup>
import { ref, computed, watch, onMounted } from "vue";
import { useQuasar } from "quasar";
import { listarCuentas } from "../services/catalogo";
import { supabase } from "../services/supabase";

const $q = useQuasar();
const cuentas = ref([]);
const opcionesCuenta = ref([]);
const opcionesFiltradas = ref([]);
const cuentaId = ref(null);
const desde = ref(null);
const hasta = ref(new Date().toLocaleDateString("en-CA"));
const cargando = ref(false);
const filas = ref([]);

const fmt = (n) =>
  Number(n || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const money = (n) => (n < 0 ? "-$" : "$") + fmt(Math.abs(n));

const cuentaSeleccionada = computed(() =>
  cuentas.value.find((c) => c.id_cuenta === cuentaId.value),
);

function filtrarCuentas(val, update) {
  update(() => {
    const q = val.toLowerCase();
    opcionesFiltradas.value = q
      ? opcionesCuenta.value.filter((o) => o.label.toLowerCase().includes(q))
      : opcionesCuenta.value;
  });
}

async function cargarCuentas() {
  const todas = await listarCuentas();
  const padres = new Set(todas.map((c) => c.id_cuenta_padre).filter(Boolean));
  cuentas.value = todas.filter((c) => !padres.has(c.id_cuenta));
  opcionesCuenta.value = cuentas.value.map((c) => ({
    label: `${c.codigo} · ${c.nombre}`,
    value: c.id_cuenta,
  }));
  opcionesFiltradas.value = opcionesCuenta.value;
}

async function cargar() {
  if (!cuentaId.value) {
    filas.value = [];
    return;
  }
  cargando.value = true;
  try {
    let query = supabase
      .from("detalle_asiento")
      .select(
        `
        id_detalle,
        debe,
        haber,
        asiento_contable!inner (
          id_asiento,
          fecha,
          descripcion
        )
      `,
      )
      .eq("id_cuenta", cuentaId.value);

    if (desde.value) query = query.gte("asiento_contable.fecha", desde.value);
    if (hasta.value) query = query.lte("asiento_contable.fecha", hasta.value);

    const { data, error } = await query;
    if (error) throw error;

    filas.value = (data || [])
      .map((d) => ({
        id_detalle: d.id_detalle,
        id_asiento: d.asiento_contable.id_asiento,
        fecha: d.asiento_contable.fecha,
        descripcion: d.asiento_contable.descripcion,
        debe: Number(d.debe || 0),
        haber: Number(d.haber || 0),
      }))
      .sort(
        (a, b) =>
          a.fecha.localeCompare(b.fecha) ||
          a.id_asiento - b.id_asiento ||
          a.id_detalle - b.id_detalle,
      );
  } catch (e) {
    $q.notify({
      type: "negative",
      message: "No se pudo cargar el libro mayor: " + e.message,
    });
  } finally {
    cargando.value = false;
  }
}

const movimientos = computed(() => {
  const esDeudora = cuentaSeleccionada.value?.naturaleza === "Deudor";
  let acumulado = 0;
  return filas.value.map((m) => {
    acumulado += esDeudora ? m.debe - m.haber : m.haber - m.debe;
    return { ...m, saldo: acumulado };
  });
});

const totales = computed(() => {
  const debe = movimientos.value.reduce((s, m) => s + m.debe, 0);
  const haber = movimientos.value.reduce((s, m) => s + m.haber, 0);
  const saldo = movimientos.value.length
    ? movimientos.value[movimientos.value.length - 1].saldo
    : 0;
  return { debe, haber, saldo };
});

watch([cuentaId, desde, hasta], cargar);
onMounted(async () => {
  try {
    await cargarCuentas();
  } catch (e) {
    $q.notify({
      type: "negative",
      message: "No se pudo cargar el catálogo: " + e.message,
    });
  }
});
</script>
