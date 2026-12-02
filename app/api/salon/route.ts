import { neon } from '@neondatabase/serverless';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const codigoAula = searchParams.get('aula'); // Ejemplo: /api/salon?aula=AULA-101

  if (!codigoAula) {
    return NextResponse.json({ error: 'Parámetro aula requerido' }, { status: 400 });
  }

  try {
    const sql = neon(process.env.DATABASE_URL!);

    // 1. Obtener la clase que se está dictando en este momento en esa aula
    const clase = await sql`
      SELECT h.id AS horario_id, m.nombre AS materia, m.profesor, h.hora_inicio, h.hora_fin
      FROM horarios h
      JOIN aulas a ON h.aula_id = a.id
      JOIN materias m ON h.materia_id = m.id
      WHERE a.codigo = ${codigoAula}
        AND h.dia_semana = EXTRACT(ISODOW FROM (NOW() AT TIME ZONE 'America/Bogota'))
        AND (NOW() AT TIME ZONE 'America/Bogota')::TIME BETWEEN (h.hora_inicio - INTERVAL '15 minutes') AND h.hora_fin
      LIMIT 1
    `;

    if (clase.length === 0) {
      return NextResponse.json({ 
        activa: false, 
        mensaje: 'No hay clase programada en este momento en este salón.',
        asistentes: [] 
      });
    }

    // 2. Obtener la lista de alumnos que ya marcaron asistencia hoy para esta clase
    const asistentes = await sql`
      SELECT e.matricula, e.nombre, e.apellido, asis.hora_entrada, asis.estado
      FROM asistencias asis
      JOIN estudiantes e ON asis.estudiante_id = e.id
      WHERE asis.horario_id = ${clase[0].horario_id}
        AND asis.fecha = (NOW() AT TIME ZONE 'America/Bogota')::DATE
      ORDER BY asis.hora_entrada DESC
    `;

    return NextResponse.json({
      activa: true,
      clase: clase[0],
      total_presentes: asistentes.length,
      asistentes
    }, {
      headers: {
        'Access-Control-Allow-Origin': '*', // Permite solicitudes CORS desde las webs externas de los salones
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      }
    });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}