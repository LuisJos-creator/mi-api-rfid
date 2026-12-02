'use client';

import { useState, useEffect } from 'react';

interface Estudiante {
  id: number;
  matricula: string;
  nombre: string;
  apellido: string;
}

export default function PaginaRegistro() {
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [mensaje, setMensaje] = useState('');
  const [cargando, setCargando] = useState(true);
  const [estudianteEnEspera, setEstudianteEnEspera] = useState<number | null>(null);
  const [segundosRestantes, setSegundosRestantes] = useState<number>(0);

  const cargarPendientes = async () => {
    try {
      const res = await fetch('/api/registro');
      const data = await res.json();
      if (data.ok) {
        setEstudiantes(data.estudiantes);
        
        // Si teníamos un estudiante en espera y ya no aparece, ¡se vinculó con éxito!
        if (estudianteEnEspera) {
          const aunExiste = data.estudiantes.some((e: Estudiante) => e.id === estudianteEnEspera);
          if (!aunExiste) {
            setMensaje('¡Tarjeta vinculada exitosamente! El alumno ha sido actualizado.');
            setEstudianteEnEspera(null);
            setSegundosRestantes(0);
          }
        }
      }
    } catch (error) {
      console.error('Error al cargar estudiantes:', error);
    } finally {
      setCargando(false);
    }
  };

  // Carga inicial
  useEffect(() => {
    cargarPendientes();
  }, []);

  // Temporizador de cuenta regresiva (60 segundos)
  useEffect(() => {
    if (segundosRestantes <= 0) {
      if (estudianteEnEspera) {
        setMensaje('Tiempo agotado. La sesión de vinculación expiró. Inténtalo de nuevo.');
        setEstudianteEnEspera(null);
      }
      return;
    }

    const timer = setTimeout(() => {
      setSegundosRestantes(segundosRestantes - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [segundosRestantes, estudianteEnEspera]);

  // Sondeo automático (Polling) cada 3 segundos mientras estemos esperando
  useEffect(() => {
    if (!estudianteEnEspera) return;

    const intervalo = setInterval(() => {
      cargarPendientes();
    }, 3000);

    return () => clearInterval(intervalo);
  }, [estudianteEnEspera]);

  const iniciarVinculacion = async (estudiante: Estudiante) => {
    const nombreCompleto = `${estudiante.nombre} ${estudiante.apellido}`;
    setMensaje(`Esperando tarjeta para ${nombreCompleto}... Acerque la tarjeta a la terminal.`);
    setEstudianteEnEspera(estudiante.id);
    setSegundosRestantes(60); // Iniciamos el conteo en 60 segundos

    try {
      const res = await fetch('/api/registro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estudiante_id: estudiante.id }),
      });

      const data = await res.json();
      if (!data.ok) {
        setMensaje(`Error: ${data.mensaje}`);
        setEstudianteEnEspera(null);
        setSegundosRestantes(0);
      }
    } catch (error) {
      setMensaje('Error de conexión con el servidor.');
      setEstudianteEnEspera(null);
      setSegundosRestantes(0);
    }
  };

  return (
    <main style={{ padding: '40px', fontFamily: 'sans-serif', maxWidth: '800px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ color: '#2563eb', margin: 0 }}>🪪 Vinculación de Tarjetas</h1>
        <button
          onClick={cargarPendientes}
          style={{ background: '#f3f4f6', border: '1px solid #d1d5db', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer' }}
        >
          ↻ Actualizar Lista
        </button>
      </div>
      <p style={{ color: '#4b5563' }}>Solo se muestran estudiantes activos que aún no tienen tarjeta asignada.</p>

      {mensaje && (
        <div style={{ 
          padding: '15px', 
          background: estudianteEnEspera ? '#eff6ff' : '#f0fdf4', 
          border: `1px solid ${estudianteEnEspera ? '#bfdbfe' : '#bbf7d0'}`, 
          borderRadius: '8px', 
          margin: '20px 0', 
          color: estudianteEnEspera ? '#1e40af' : '#166534',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <strong>Estado:</strong> {mensaje}
          </div>
          {estudianteEnEspera && (
            <div style={{ background: '#2563eb', color: 'white', padding: '4px 10px', borderRadius: '20px', fontSize: '0.85em', fontWeight: 'bold' }}>
              ⏱️ {segundosRestantes}s
            </div>
          )}
        </div>
      )}

      {cargando ? (
        <p>Cargando alumnos pendientes...</p>
      ) : estudiantes.length === 0 ? (
        <div style={{ padding: '30px', textAlign: 'center', background: '#f9fafb', borderRadius: '8px', border: '1px dashed #d1d5db' }}>
          <p style={{ margin: 0, color: '#374151', fontWeight: 'bold' }}>¡Todo al día!</p>
          <p style={{ margin: '5px 0 0', color: '#6b7280' }}>Todos los estudiantes activos ya tienen una tarjeta vinculada.</p>
        </div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, marginTop: '20px' }}>
          {estudiantes.map((est) => (
            <li
              key={est.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '14px 16px',
                borderBottom: '1px solid #e5e7eb',
              }}
            >
              <div>
                <strong>{est.nombre} {est.apellido}</strong>{' '}
                <span style={{ color: '#6b7280', fontSize: '0.9em' }}>({est.matricula})</span>
              </div>
              <button
                onClick={() => iniciarVinculacion(est)}
                disabled={estudianteEnEspera !== null}
                style={{
                  background: estudianteEnEspera !== null ? '#9ca3af' : '#2563eb',
                  color: 'white',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  cursor: estudianteEnEspera !== null ? 'not-allowed' : 'pointer',
                }}
              >
                {estudianteEnEspera === est.id ? 'Esperando...' : 'Vincular Tarjeta'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}