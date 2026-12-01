import { supabase } from './supabase'

export async function procesarPlanilla({
  nombre,
  tipoPersonal,
  salarioBase,
  dias,
  bonos,
  fecha,
  descuentoDeuda
}) {
  const { data, error } = await supabase.rpc('registrar_planilla', {
    p_nombre: nombre,
    p_tipo: tipoPersonal,
    p_salario_base: salarioBase,
    p_dias: dias,
    p_bonos: bonos || 0,
    p_fecha: fecha,
    p_descuento: descuentoDeuda || 0
  })
  if (error) throw error
  return data
}

export async function listarPlanillas(limite = 20) {
  const { data, error } = await supabase
    .from('planilla')
    .select('*')
    .order('id_planilla', { ascending: false })
    .limit(limite)
  if (error) throw error
  return data
}
export async function obtenerDeuda(nombre) {
  const { data, error } = await supabase
    .from('deudas_empleados')
    .select('id_deuda, concepto, institucion, monto, abonado, fecha')
    .ilike('nombre_empleado', nombre.trim())
    .eq('estado', 'pendiente')
    .eq('cerrada', false)
  if (error) throw error
  const items = (data || []).map(d => ({
    ...d,
    saldo: Number(d.monto) - Number(d.abonado)
  }))
  return { items, total: items.reduce((t, d) => t + d.saldo, 0) }
}

export async function listarDeudas(filtro = 'activa') {
  let q = supabase
    .from('deudas_empleados')
    .select('*')
    .order('id_deuda', { ascending: false })
    .limit(300)
  if (filtro === 'activa' || filtro === 'inactiva')
    q = q.eq('estado_deuda', filtro)
  const { data, error } = await q
  if (error) throw error
  return data
}

export async function cerrarDeuda(idDeuda, motivo = null) {
  const { error } = await supabase.rpc('cerrar_deuda', {
    p_id: idDeuda,
    p_motivo: motivo || null
  })
  if (error) throw error
}

export async function anularDeuda(idDeuda, motivo) {
  const { error } = await supabase.rpc('anular_deuda', {
    p_id: idDeuda,
    p_motivo: motivo
  })
  if (error) throw error
}

export async function urlDocumentoDeuda(ruta) {
  const { data, error } = await supabase.storage
    .from('documentos-deudas')
    .createSignedUrl(ruta, 3600)
  if (error) throw error
  return data.signedUrl
}
