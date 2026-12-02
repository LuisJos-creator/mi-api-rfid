import { neon } from '@neondatabase/serverless';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { uid, codigo_aula } = body; // Recibe el UID de la tarjeta y el código del salón

    if (!uid || !codigo_aula) {
      return NextResponse.json({ error: 'Faltan parámetros (uid o codigo_aula)' }, { status: 400 });
    }

    const sql = neon(process.env.DATABASE_URL!);

    const uidLimpio = uid.trim().toUpperCase();

    // 1. Buscar la tarjeta y su estudiante asociado
    const resultadoTarjeta = await sql`
      SELECT 
        t.activa AS tarjeta_activa, 
        e.id AS estudiante_id, 
        e.nombre, 
        e.apellido, 
        e.activo AS alumno_activo
      FROM tarjetas t
      JOIN estudiantes e ON t.estudiante_id = e.id
      WHERE t.uid = ${uidLimpio}
    `;

    if (resultadoTarjeta.length === 0 || !resultadoTarjeta[0].tarjeta_activa || !resultadoTarjeta[0].alumno_activo) {
      return NextResponse.json({ 
        autorizado: false, 
        mensaje: 'Tarjeta Invalida' // Máximo 16 caracteres para la pantalla LCD 16x2
      }, { status: 403 });
    }

    const alumno = resultadoTarjeta[0];

    // 2. Validar si tiene clase en este salón en este momento exacto
    const claseActual = await sql`
      SELECT h.id AS horario_id, h.aula_id, m.nombre AS materia
      FROM horarios h
      JOIN aulas a ON h.aula_id = a.id
      JOIN materias m ON h.materia_id = m.id
      JOIN inscripciones i ON i.materia_id = m.id
      WHERE a.codigo = ${codigo_aula}
        AND i.estudiante_id = ${alumno.estudiante_id}
        AND h.dia_semana = EXTRACT(ISODOW FROM (NOW() AT TIME ZONE 'America/Bogota'))
        AND (NOW() AT TIME ZONE 'America/Bogota')::TIME BETWEEN (h.hora_inicio - INTERVAL '15 minutes') AND h.hora_fin
      LIMIT 1
    `;

    if (claseActual.length === 0) {
      return NextResponse.json({ 
        autorizado: false, 
        mensaje: 'Fuera de Horario' 
      }, { status: 403 });
    }

    const clase = claseActual[0];

    // 3. Registrar la asistencia (Evita duplicados el mismo día con ON CONFLICT)
    await sql`
      INSERT INTO asistencias (estudiante_id, horario_id, aula_id, fecha, hora_entrada)
      VALUES (
        ${alumno.estudiante_id}, 
        ${clase.horario_id}, 
        ${clase.aula_id}, 
        (NOW() AT TIME ZONE 'America/Bogota')::DATE,
        (NOW() AT TIME ZONE 'America/Bogota')::TIME
      )
      ON CONFLICT (estudiante_id, horario_id, fecha) DO NOTHING
    `;

    // Recortar nombre para la pantalla LCD (máx 15 chars)
    const primerNombre = alumno.nombre.split(' ')[0];

    return NextResponse.json({ 
      autorizado: true, 
      mensaje: `Hola ${primerNombre}`,
      materia: clase.materia
    });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}