import { supabase } from './supabase'

export async function listarColaboradores() {
  const { data, error } = await supabase
    .from('colaboradores')
    .select('*')
    .eq('activo', true)
    .order('nombre')
  if (error) throw error
  return data
}

export async function crearColaborador({ nombre, tipoPersonal, salarioBase }) {
  const { data, error } = await supabase
    .from('colaboradores')
    .insert({
      nombre: nombre.trim(),
      tipo_personal: tipoPersonal,
      salario_base: salarioBase
    })
    .select()
    .single()
  if (error) {
    if (error.code === '23505')
      throw new Error('Ya existe un colaborador con ese nombre')
    throw error
  }
  return data
}

export async function asignarDeuda({
  nombre,
  concepto,
  monto,
  fecha,
  institucion,
  archivo
}) {
  const { data, error } = await supabase.rpc('asignar_deuda', {
    p_nombre: nombre,
    p_concepto: concepto || null,
    p_monto: monto,
    p_fecha: fecha
  })
  if (error) throw error

  if (institucion?.trim() || archivo) {
    let id =
      typeof data === 'number' ? data : (data?.id_deuda ?? data?.[0]?.id_deuda)
    if (!id) {
      const { data: ult } = await supabase
        .from('deudas_empleados')
        .select('id_deuda')
        .ilike('nombre_empleado', nombre.trim())
        .order('id_deuda', { ascending: false })
        .limit(1)
        .maybeSingle()
      id = ult?.id_deuda
    }
    if (id) {
      let ruta = null
      if (archivo) {
        const ext = archivo.name.split('.').pop()
        ruta = `deuda_${id}_${Date.now()}.${ext}`
        const { error: eUp } = await supabase.storage
          .from('documentos-deudas')
          .upload(ruta, archivo)
        if (eUp) throw eUp
      }
      const { error: eC } = await supabase.rpc('completar_deuda', {
        p_id: id,
        p_institucion: institucion?.trim() || null,
        p_ruta: ruta
      })
      if (eC) throw eC
    }
  }
  return data
}
