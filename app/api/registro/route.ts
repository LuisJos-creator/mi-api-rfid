import { neon } from '@neondatabase/serverless';
import { NextResponse } from 'next/server';

// GET: Para que la web consulte los alumnos que NO tienen tarjeta
export async function GET() {
  try {
    const sql = neon(process.env.DATABASE_URL!);
    const estudiantes = await sql`
      SELECT e.id, e.matricula, e.nombre, e.apellido
      FROM estudiantes e
      LEFT JOIN tarjetas t ON e.id = t.estudiante_id
      WHERE e.activo = TRUE AND t.id IS NULL
      ORDER BY e.apellido ASC, e.nombre ASC
    `;
    return NextResponse.json({ ok: true, estudiantes });
  } catch (error: any) {
    return NextResponse.json({ ok: false, mensaje: error.message }, { status: 500 });
  }
}

// POST: Maneja tanto al ESP32 (envía uid) como a la Web (envía estudiante_id)
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const sql = neon(process.env.DATABASE_URL!);

    // CASO A: Viene desde la Web para iniciar la sesión de escucha de un alumno
    if (body.estudiante_id) {
      await sql`
        UPDATE sesion_registro 
        SET estudiante_id = ${body.estudiante_id}, 
            expira_en = NOW() + INTERVAL '60 seconds'
        WHERE id = 1
      `;
      return NextResponse.json({ ok: true, mensaje: 'Sesión iniciada en la base de datos.' });
    }

    // CASO B: Viene desde el ESP32 con el UID de la tarjeta física
    if (body.uid) {
      const uidLimpio = body.uid.trim().toUpperCase();

      const sesion = await sql`
        SELECT sr.estudiante_id, e.nombre, e.apellido 
        FROM sesion_registro sr
        JOIN estudiantes e ON sr.estudiante_id = e.id
        WHERE sr.id = 1 AND sr.expira_en > NOW()
      `;

      if (sesion.length === 0) {
        return NextResponse.json({ ok: false, mensaje: 'Sin alumno activo' }, { status: 409 });
      }

      const estudiante = sesion[0];

      const tarjetaExistente = await sql`SELECT id FROM tarjetas WHERE uid = ${uidLimpio}`;
      if (tarjetaExistente.length > 0) {
        return NextResponse.json({ ok: false, mensaje: 'Tarjeta en uso' }, { status: 409 });
      }

      await sql`DELETE FROM tarjetas WHERE estudiante_id = ${estudiante.estudiante_id}`;
      await sql`INSERT INTO tarjetas (uid, estudiante_id) VALUES (${uidLimpio}, ${estudiante.estudiante_id})`;
      await sql`UPDATE sesion_registro SET estudiante_id = NULL, expira_en = NULL WHERE id = 1`;

      return NextResponse.json({ 
        ok: true, 
        alumno: `${estudiante.nombre} ${estudiante.apellido}`,
        mensaje: 'Vinculada OK' 
      });
    }

    return NextResponse.json({ ok: false, mensaje: 'Datos incompletos' }, { status: 400 });

  } catch (error: any) {
    return NextResponse.json({ ok: false, mensaje: error.message }, { status: 500 });
  }
}