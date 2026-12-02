# 🪪 mi-api-rfid — Sistema de Control de Acceso y Asistencia RFID

Backend API y panel web construido con **Next.js (App Router)**, **TypeScript** y **PostgreSQL serverless (Neon)** para gestionar el control de acceso por horario, registro de asistencia escolar y vinculación remota de tarjetas RFID mediante terminales **ESP32** (con salida optimizada para pantallas **LCD 16x2**).

---

## 📋 Tabla de Contenidos

- [Características Principales](#-características-principales)
- [Arquitectura y Stack Tecnológico](#-arquitectura-y-stack-tecnológico)
- [Estructura del Proyecto](#-estructura-del-proyecto)
- [Requisitos Previos e Instalación](#-requisitos-previos-e-instalación)
- [Variables de Entorno](#-variables-de-entorno)
- [Esquema de Base de Datos (PostgreSQL / Neon)](#-esquema-de-base-de-datos-postgresql--neon)
- [Rutas de la Interfaz Web](#-rutas-de-la-interfaz-web)
- [Documentación de la API](#-documentación-de-la-api)
  - [`POST /api/rfid`](#post-apirfid)
  - [`GET /api/registro`](#get-apiregistro)
  - [`POST /api/registro`](#post-apiregistro)
  - [`GET /api/salon`](#get-apisalon)
- [Flujos de Funcionamiento](#-flujos-de-funcionamiento)
- [Scripts Disponibles](#-scripts-disponibles)
- [Despliegue](#-despliegue)

---

## ✨ Características Principales

- **Validación de acceso en tiempo real (`POST /api/rfid`)**: Verifica que la tarjeta y el estudiante estén activos, que el alumno esté inscrito en la materia programada en ese salón y que la lectura ocurra dentro del horario permitido (desde **15 minutos antes** del inicio hasta la hora de fin).
- **Registro automático sin duplicados**: Al autorizar el acceso, registra la asistencia del día evitando múltiples inserciones para el mismo estudiante, horario y fecha (`ON CONFLICT DO NOTHING`).
- **Mensajes listos para LCD 16x2**: Las respuestas al ESP32 devuelven textos cortos (`"Tarjeta Invalida"`, `"Fuera de Horario"`, `"Hola <PrimerNombre>"`, `"Vinculada OK"`).
- **Vinculación remota de tarjetas (`/registro` + `/api/registro`)**: Panel web que lista estudiantes activos sin tarjeta y abre una ventana de escucha de **60 segundos** para asociar el UID leído por el ESP32, con sondeo automático cada **3 segundos**.
- **Consulta por salón para pantallas o webs externas (`GET /api/salon`)**: Expone la clase en curso y los asistentes del día con cabeceras CORS abiertas (`Access-Control-Allow-Origin: *`).
- **Zona horaria unificada**: Todas las validaciones de día (`ISODOW`), fecha y hora utilizan `America/Bogota`.

---

## 🛠 Arquitectura y Stack Tecnológico

| Tecnología | Versión / Uso |
| :--- | :--- |
| **Next.js** | `16.4.5` (App Router, `cacheComponents`, `partialPrefetching`, Turbopack) |
| **React / React DOM** | `19.3.0` |
| **TypeScript** | `^5` (`strict: true`, alias `@/*`) |
| **Base de Datos** | `@neondatabase/serverless` `^1.2.0` (PostgreSQL en Neon) |
| **Estilos y Fuentes** | Tailwind CSS v4 (`@tailwindcss/turbopack`), `next/font/google` (`Geist`, `Geist_Mono`) |
| **Linter** | ESLint `^9` (`eslint-config-next`) |

---

## 📁 Estructura del Proyecto

```text
mi-api-rfid/
├── app/
│   ├── api/
│   │   ├── registro/
│   │   │   └── route.ts     # GET (alumnos sin tarjeta) y POST (iniciar sesión / vincular UID)
│   │   ├── rfid/
│   │   │   └── route.ts     # POST (validar acceso RFID por horario y registrar asistencia)
│   │   └── salon/
│   │       └── route.ts     # GET (clase activa y lista de asistentes por código de aula)
│   ├── registro/
│   │   └── page.tsx         # Interfaz web para vinculación de tarjetas RFID
│   ├── favicon.ico
│   ├── globals.css          # Estilos globales
│   ├── layout.tsx           # Layout raíz con fuentes Geist y Geist Mono
│   └── page.tsx             # Página raíz de verificación de estado de la API
├── AGENTS.md                # Reglas de Next.js para agentes de desarrollo
├── eslint.config.mjs        # Configuración de ESLint
├── next.config.ts           # Configuración de Next.js (Turbopack, cacheComponents, etc.)
├── package.json             # Dependencias y scripts
├── README.md                # Documentación del proyecto
└── tsconfig.json            # Configuración de TypeScript
```

---

## 🚀 Requisitos Previos e Instalación

1. **Node.js** (v20 o superior recomendado) y **npm**.
2. Una base de datos **PostgreSQL** en [Neon](https://neon.tech/) con las tablas requeridas creadas.

Clona el repositorio e instala las dependencias:

```bash
npm install
```

Configura las variables de entorno (ver sección siguiente) y levanta el servidor de desarrollo:

```bash
npm run dev
```

La aplicación quedará disponible en [http://localhost:3000](http://localhost:3000).

---

## 🔐 Variables de Entorno

Crea un archivo `.env.local` en la raíz del proyecto con la cadena de conexión de Neon:

```env
DATABASE_URL="postgresql://<usuario>:<contraseña>@<host>/<base_de_datos>?sslmode=require"
```

> Todos los endpoints (`rfid`, `registro` y `salon`) leen `process.env.DATABASE_URL`.

---

## 🗄 Esquema de Base de Datos (PostgreSQL / Neon)

Las consultas SQL de la API operan sobre las siguientes tablas y columnas:

- **`estudiantes`**:
  - `id` (PK)
  - `matricula` (texto)
  - `nombre` (texto)
  - `apellido` (texto)
  - `activo` (booleano)
- **`tarjetas`**:
  - `id` (PK)
  - `uid` (texto, almacenado en mayúsculas y sin espacios laterales)
  - `estudiante_id` (FK -> `estudiantes.id`)
  - `activa` (booleano)
- **`aulas`**:
  - `id` (PK)
  - `codigo` (texto, ej. `AULA-101`)
- **`materias`**:
  - `id` (PK)
  - `nombre` (texto)
  - `profesor` (texto)
- **`horarios`**:
  - `id` (PK)
  - `aula_id` (FK -> `aulas.id`)
  - `materia_id` (FK -> `materias.id`)
  - `dia_semana` (entero ISO `1` = lunes ... `7` = domingo)
  - `hora_inicio` (`TIME`)
  - `hora_fin` (`TIME`)
- **`inscripciones`**:
  - `estudiante_id` (FK -> `estudiantes.id`)
  - `materia_id` (FK -> `materias.id`)
- **`asistencias`**:
  - `estudiante_id` (FK -> `estudiantes.id`)
  - `horario_id` (FK -> `horarios.id`)
  - `aula_id` (FK -> `aulas.id`)
  - `fecha` (`DATE`)
  - `hora_entrada` (`TIME`)
  - `estado` (texto)
  - **Restricción requerida**: `UNIQUE (estudiante_id, horario_id, fecha)` para que funcione `ON CONFLICT (estudiante_id, horario_id, fecha) DO NOTHING`.
- **`sesion_registro`**:
  - `id` (PK; la aplicación utiliza la fila fija con `id = 1`)
  - `estudiante_id` (FK -> `estudiantes.id`, nullable)
  - `expira_en` (`TIMESTAMP` / `TIMESTAMPTZ`, nullable)

> **Nota importante**: Debe existir inicialmente el registro con `id = 1` en la tabla `sesion_registro` para que los `UPDATE` de inicio y limpieza de sesión surtan efecto.

---

## 🖥 Rutas de la Interfaz Web

### `/` (`app/page.tsx`)
Página de estado simple que confirma que el servidor está en línea y listo para recibir peticiones del ESP32.

### `/registro` (`app/registro/page.tsx`)
Panel interactivo para vincular tarjetas RFID nuevas a estudiantes:
1. Consulta `GET /api/registro` al cargar y muestra únicamente estudiantes con `activo = TRUE` que no tienen tarjeta asignada.
2. Incluye botón **`↻ Actualizar Lista`** para refrescar manualmente.
3. Al hacer clic en **`Vincular Tarjeta`** junto a un estudiante:
   - Envía `POST /api/registro` con `{ estudiante_id }`.
   - Bloquea los demás botones e inicia un temporizador visual de **60 segundos**.
   - Realiza sondeo (*polling*) cada **3 segundos** a `GET /api/registro`.
   - Si el estudiante desaparece de la lista de pendientes antes de agotarse el tiempo, muestra confirmación de vinculación exitosa; si el contador llega a `0`, informa que la sesión expiró.

---

## 📡 Documentación de la API

### `POST /api/rfid`
Valida el acceso de una tarjeta RFID en un salón específico y registra la asistencia si corresponde. Pensado para ser llamado por el lector ESP32.

**Cuerpo de la petición (`application/json`):**
```json
{
  "uid": "A1B2C3D4",
  "codigo_aula": "AULA-101"
}
```
> El servidor normaliza `uid` aplicando `.trim().toUpperCase()`.

**Respuestas:**

- **`200 OK`** — Acceso autorizado y asistencia registrada:
  ```json
  {
    "autorizado": true,
    "mensaje": "Hola Carlos",
    "materia": "Robótica I"
  }
  ```
  *(El saludo toma únicamente la primera palabra de `nombre` para ajustarse a la pantalla LCD).*

- **`400 Bad Request`** — Faltan `uid` o `codigo_aula`:
  ```json
  {
    "error": "Faltan parámetros (uid o codigo_aula)"
  }
  ```

- **`403 Forbidden`** — Tarjeta inexistente, tarjeta inactiva o estudiante inactivo:
  ```json
  {
    "autorizado": false,
    "mensaje": "Tarjeta Invalida"
  }
  ```

- **`403 Forbidden`** — El estudiante no tiene clase inscrita en ese salón en el día/hora actual (ventana: `[hora_inicio - 15 min, hora_fin]` en `America/Bogota`):
  ```json
  {
    "autorizado": false,
    "mensaje": "Fuera de Horario"
  }
  ```

- **`500 Internal Server Error`** — Error de base de datos o servidor:
  ```json
  {
    "error": "Mensaje de error"
  }
  ```

**Ejemplo con `curl`:**
```bash
curl -X POST http://localhost:3000/api/rfid \
  -H "Content-Type: application/json" \
  -d '{"uid":"A1B2C3D4","codigo_aula":"AULA-101"}'
```

---

### `GET /api/registro`
Obtiene la lista de estudiantes activos que aún no tienen ninguna tarjeta vinculada, ordenados por `apellido ASC, nombre ASC`.

**Respuestas:**

- **`200 OK`**:
  ```json
  {
    "ok": true,
    "estudiantes": [
      {
        "id": 12,
        "matricula": "20260012",
        "nombre": "Ana",
        "apellido": "Gómez"
      }
    ]
  }
  ```

- **`500 Internal Server Error`**:
  ```json
  {
    "ok": false,
    "mensaje": "Mensaje de error"
  }
  ```

---

### `POST /api/registro`
Endpoint dual usado tanto por la interfaz web (para abrir la ventana de escucha) como por el ESP32 (para enviar el UID leído).

#### Caso A: Iniciar sesión de vinculación (desde la Web)
**Cuerpo (`application/json`):**
```json
{
  "estudiante_id": 12
}
```
Actualiza `sesion_registro` (`id = 1`) con el `estudiante_id` y establece `expira_en = NOW() + INTERVAL '60 seconds'`.

- **`200 OK`**:
  ```json
  {
    "ok": true,
    "mensaje": "Sesión iniciada en la base de datos."
  }
  ```

#### Caso B: Asociar tarjeta leída (desde el ESP32)
**Cuerpo (`application/json`):**
```json
{
  "uid": "A1B2C3D4"
}
```
1. Normaliza `uid` (`.trim().toUpperCase()`).
2. Verifica que exista una sesión vigente en `sesion_registro` (`id = 1 AND expira_en > NOW()`).
3. Comprueba que el `uid` no esté asignado ya a otra tarjeta.
4. Elimina cualquier tarjeta previa del estudiante, inserta la nueva en `tarjetas` y limpia `sesion_registro` (`estudiante_id = NULL, expira_en = NULL`).

- **`200 OK`** — Vinculación exitosa:
  ```json
  {
    "ok": true,
    "alumno": "Ana Gómez",
    "mensaje": "Vinculada OK"
  }
  ```

- **`409 Conflict`** — No hay ningún estudiante esperando tarjeta o la sesión de 60s expiró:
  ```json
  {
    "ok": false,
    "mensaje": "Sin alumno activo"
  }
  ```

- **`409 Conflict`** — El UID ya pertenece a otra tarjeta registrada:
  ```json
  {
    "ok": false,
    "mensaje": "Tarjeta en uso"
  }
  ```

- **`400 Bad Request`** — No se envió ni `estudiante_id` ni `uid`:
  ```json
  {
    "ok": false,
    "mensaje": "Datos incompletos"
  }
  ```

- **`500 Internal Server Error`**:
  ```json
  {
    "ok": false,
    "mensaje": "Mensaje de error"
  }
  ```

---

### `GET /api/salon`
Consulta qué clase se está dictando en este momento en un aula y devuelve los estudiantes que ya registraron asistencia hoy. Incluye cabeceras CORS (`Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET, OPTIONS`) cuando hay clase activa.

**Parámetros Query:**
- `aula` *(requerido)*: Código del salón (ej. `AULA-101`).

**Respuestas:**

- **`200 OK`** — Con clase activa:
  ```json
  {
    "activa": true,
    "clase": {
      "horario_id": 5,
      "materia": "Robótica I",
      "profesor": "Ing. Pérez",
      "hora_inicio": "08:00:00",
      "hora_fin": "10:00:00"
    },
    "total_presentes": 1,
    "asistentes": [
      {
        "matricula": "20260012",
        "nombre": "Ana",
        "apellido": "Gómez",
        "hora_entrada": "07:55:12",
        "estado": "presente"
      }
    ]
  }
  ```

- **`200 OK`** — Sin clase activa en este momento:
  ```json
  {
    "activa": false,
    "mensaje": "No hay clase programada en este momento en este salón.",
    "asistentes": []
  }
  ```

- **`400 Bad Request`** — Falta el parámetro `aula`:
  ```json
  {
    "error": "Parámetro aula requerido"
  }
  ```

- **`500 Internal Server Error`**:
  ```json
  {
    "error": "Mensaje de error"
  }
  ```

**Ejemplo con `curl`:**
```bash
curl "http://localhost:3000/api/salon?aula=AULA-101"
```

---

## 🔄 Flujos de Funcionamiento

### 1. Control de Acceso y Asistencia (ESP32 -> API)
1. El estudiante acerca su tarjeta al lector RFID del salón (`AULA-101`).
2. El ESP32 envía `POST /api/rfid` con `{ uid, codigo_aula }`.
3. La API valida tarjeta/alumno activos y horario vigente en `America/Bogota` (hasta 15 min antes del inicio).
4. Si es válido, inserta la asistencia del día (sin duplicar) y responde `autorizado: true` con `"Hola <Nombre>"` para mostrar en la pantalla LCD.

### 2. Vinculación de Nueva Tarjeta (Web + ESP32)
1. El administrador abre `/registro` en el navegador y selecciona un estudiante sin tarjeta.
2. La web llama a `POST /api/registro` con `{ estudiante_id }` y abre una ventana de 60 segundos.
3. El administrador acerca la tarjeta nueva al ESP32 en modo registro, el cual envía `POST /api/registro` con `{ uid }`.
4. La API vincula el UID al estudiante en sesión, limpia la sesión y la web detecta el cambio en el siguiente sondeo (cada 3s).

---

## 📦 Scripts Disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia el servidor de desarrollo de Next.js. |
| `npm run build` | Compila la aplicación para producción. |
| `npm start` | Inicia el servidor compilado en modo producción. |
| `npm run lint` | Ejecuta ESLint sobre el proyecto. |

---

## ☁️ Despliegue

El proyecto está listo para desplegarse en **Vercel** o cualquier plataforma compatible con Next.js:
1. Conecta el repositorio en Vercel.
2. Agrega la variable de entorno `DATABASE_URL` en la configuración del proyecto.
3. Despliega la rama principal.
