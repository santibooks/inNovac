# Quickster — Control de asistencia laboral por QR

Cada empleado tiene una credencial con un **QR que rota cada 5 minutos**
(por seguridad, evita capturas de pantalla usadas para falsificar
asistencia). El supervisor de cada área/sucursal escanea al llegar el
empleado, y la entrada queda registrada al instante con fecha y hora
exactas — lista para exportar a Excel.

Stack: **Next.js 14** + **Supabase** (auth + Postgres) + **html5-qrcode**
(escáner) + **qrcode** (generación) + **xlsx / SheetJS** (exportar) +
firma **HMAC-SHA256** para los tokens rotativos.

---

## Cómo funciona

- **Empleado** (`/employee`): ve su credencial con QR rotativo y puede
  unirse a un área con un código.
- **Administrador** (`/admin`): ve sus áreas/sucursales y puede crear
  nuevas (cada una genera un código de 6 caracteres para compartir).
- **Detalle de área** (`/admin/[areaId]`): activa la cámara para
  escanear entradas, ve en vivo "Registrados hoy", el roster de
  empleados, y tiene el botón **"Exportar a Excel"**.
- **Exportar a Excel**: descarga un `.xlsx` con columnas **Empleado,
  No. empleado, Día, Mes, Año, Hora** — una fila por cada entrada
  registrada en esa área.
- Un empleado no puede registrar dos entradas el mismo día en la misma
  área (protección automática a nivel de base de datos).

---

## 1. Crear el proyecto en Supabase

1. https://supabase.com → **New project**.
2. **SQL Editor** → **New query** → pega todo `supabase/schema.sql` → **Run**.
3. **Project Settings → API** → copia `Project URL`, `anon public key`,
   y `service_role key`.

## 2. Configurar localmente

```bash
cd quickster
npm install
cp .env.local.example .env.local
```

Completa las 4 variables en `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
QR_SECRET=...              # genera una con: openssl rand -hex 32
```

## 3. Correrlo

```bash
npm run dev
```

## 4. Probarlo de punta a punta

1. Regístrate como **Administrador** → `/admin` → crea un área (te da
   un código).
2. Regístrate como **Empleado** (otro navegador/incógnito) → en
   `/employee`, únete con el código.
3. Como administrador, entra al área → activa la cámara → escanea el QR
   del empleado (puedes mostrarlo desde otro dispositivo).
4. Aparece al instante en "Registrados hoy".
5. Dale **"Exportar a Excel"** y revisa el archivo descargado.

## 5. Publicar en Vercel (para probar ya, gratis)

1. Sube la carpeta a GitHub.
2. https://vercel.com → **Add New Project** → importa el repo.
3. Agrega las 4 variables de entorno.
4. Deploy.

## 6. Migrar después a tu VPS de pago

Cuando tengan el VPS: Node.js + PM2 para correr la app, Nginx como
proxy con un subdominio (ej. `asistencia.tudominio.com`), y Certbot
para HTTPS (necesario para que la cámara funcione). Supabase sigue
siendo el mismo servicio en la nube — no cambia nada de la base de
datos al migrar el hosting del sitio.

---

## Estructura del proyecto

```
app/
  page.tsx                          → landing
  auth/login/page.tsx                → inicio de sesión
  auth/register/page.tsx             → registro (empleado o administrador)
  employee/page.tsx                  → credencial QR rotativa + mis áreas
  admin/page.tsx                     → lista de áreas + crear área
  admin/[areaId]/page.tsx            → escáner + registrados hoy + roster + exportar
  api/qr-token/route.ts              → genera el token QR firmado (servidor)
  api/attendance/scan/route.ts       → valida el QR y registra la entrada
  api/areas/join/route.ts            → empleado se inscribe con código
lib/
  supabase.ts                        → cliente del navegador + tipos
  supabaseAdmin.ts                   → clientes de servidor (solo API routes)
  qrToken.ts                         → firma y validación HMAC del QR rotativo
supabase/schema.sql                  → tablas, RLS y trigger de perfiles
```

## Ideas para seguir mejorándolo

- Exportar asistencia de **todas** las áreas juntas en un solo Excel.
- Filtro de rango de fechas antes de exportar.
- Reporte de faltas (empleados inscritos que no marcaron ese día).
- Notificación al administrador cuando alguien llega tarde según un
  horario configurado.
