# Realand CRM Lite

**Open-source CRM for selling lots and parcels.** Inventory by block, commercial offers with automatic payment plans, PDF quotes, payment tracking, a sales dashboard and a small commercial calendar.

**CRM de código abierto para la venta de lotes.** Inventario por manzana, ofertas comerciales con plan de pagos automático, cotización en PDF, seguimiento de cuotas, panel financiero y calendario comercial.

![Panel financiero](docs/capturas/02-dashboard.png)

---

## Funcionalidades

| Módulo | Qué hace |
|---|---|
| **Panel financiero** | Valor proyectado del inventario, valor alcanzado (ofertas aceptadas), valor recaudado, % de avance, avance por manzana y cuotas de los próximos 30 días. |
| **Lotes** | Inventario con filtros por manzana, estado y búsqueda (número, matrícula, notas). Alta, edición y borrado (administrador). Importación y exportación CSV. Valor por m² calculado. |
| **Ofertas** | Formulario con **vista previa en vivo del plan de pagos** (separación, cuota inicial en N cuotas, saldo en M cuotas ordinarias, descuento % o fijo). Estados *pendiente → aceptada → abandonada*, registro de cuotas pagadas y **PDF de la oferta**. |
| **Estado del lote** | Nunca se edita a mano: se **deriva de las ofertas** (*Disponible → Ofertado → Separado → Vendido* cuando la oferta aceptada queda totalmente pagada). Un lote solo puede tener una oferta aceptada. |
| **Calendario** | Citas comerciales (visitas, firmas, llamadas) guardadas en UTC y mostradas en la hora local del navegador. |
| **Usuarios y roles** | `admin` (todo) y `advisor` (asesor: consulta lotes, gestiona ofertas y citas). Autorización validada **en el backend**. |
| **Interfaz** | Español, modo claro/oscuro, diseño adaptable a móvil. |

## Arquitectura

```
apps/
  api/   NestJS 11 + Drizzle ORM + PostgreSQL 16   (REST, JWT, bcrypt, rate limit)
    src/<módulo>/domain/   reglas de negocio puras (plan de pagos, estados) sin framework
    drizzle/               migraciones SQL versionadas
  web/   React 19 + Vite + TypeScript              (SPA, jsPDF para la cotización)
e2e/     Playwright (Chromium escritorio y móvil)
```

- Las reglas de negocio (cálculo del plan de pagos, máquina de estados de la oferta, estado del lote, CSV) son **funciones puras** en `domain/`: se prueban de forma aislada.
- Cada cambio de ofertas y cuotas se hace en **una transacción** que bloquea el lote (`SELECT … FOR UPDATE`), así que dos asesores no pueden aceptar dos ofertas del mismo lote a la vez.
- Todo endpoint exige JWT salvo `POST /api/auth/login` y `GET /api/health` (*deny by default*). Los datos de entrada se validan con `class-validator` y se rechazan los campos desconocidos.

## Puesta en marcha

### Opción A: Docker (un comando)

```bash
docker compose up --build
docker compose exec api node dist/database/seed.js   # datos de demostración (una vez)
```

Abre <http://localhost:8080>.

### Opción B: local

Requisitos: **Node.js 20+** y **PostgreSQL 14+**.

```bash
# 1. Base de datos
createuser -P realand            # contraseña: realand
createdb -O realand realand

# 2. Dependencias (las de ambos paquetes, con npm workspaces)
npm install

# 3. Variables de entorno
cp .env.example apps/api/.env    # ajusta DATABASE_URL y JWT_SECRET
export $(grep -v '^#' apps/api/.env | xargs)

# 4. Migraciones + datos de demostración (48 lotes, 5 ofertas, 3 citas)
npm run seed

# 5. Arrancar (dos terminales)
npm run dev:api                  # http://localhost:3000/api
npm run dev:web                  # http://localhost:5173
```

Usuarios de demostración: **admin / admin1234** (administrador) y **asesor / asesor1234** (asesor). Cámbialos con `SEED_ADMIN_PASSWORD` y `SEED_ADVISOR_PASSWORD` antes de sembrar en un servidor real.

### Dependencias

No hay `requirements.txt` porque es un proyecto Node.js: el equivalente son los `package.json` (raíz, `apps/api`, `apps/web`) y el `package-lock.json`, que fija las versiones exactas. `npm ci` instala exactamente ese árbol.

## Pruebas

| Suite | Herramienta | Comando | Casos |
|---|---|---|---|
| Unitarias (dominio y guard de seguridad) | Jest + ts-jest | `npm run test:unit` | 55 |
| Integración (API real + PostgreSQL real) | Jest + Supertest | `npm run test:int` | 50 |
| Componentes y cliente HTTP (web) | Vitest + Testing Library | `npm run test:web` | 15 |
| Extremo a extremo (navegador) | Playwright | `npm run test:e2e` | 15 |

Cobertura del backend: **96 % de sentencias, 98 % de líneas**. Detalle de cómo montar el entorno, qué cubre cada suite y evidencias de ejecución en [docs/PRUEBAS.md](docs/PRUEBAS.md).

## API (resumen)

| Método y ruta | Rol | Descripción |
|---|---|---|
| `POST /api/auth/login` | público | `{username, password}` → `{accessToken, user}` |
| `GET /api/auth/me` | autenticado | usuario actual |
| `GET /api/dashboard` | autenticado | indicadores |
| `GET /api/lots?block=&status=&q=` | autenticado | inventario filtrado |
| `POST/PATCH/DELETE /api/lots[/:id]` | admin | gestión de lotes |
| `GET /api/lots/export.csv` · `POST /api/lots/import` | autenticado · admin | CSV |
| `POST /api/offers/preview` | autenticado | calcula el plan sin guardar |
| `POST /api/offers` · `GET /api/offers[/:id]` | autenticado | crear y consultar ofertas |
| `POST /api/offers/:id/accept · abandon · reopen` | autenticado | cambios de estado |
| `PUT /api/offers/:id/installments/:iid/paid` | autenticado | marcar cuota pagada |
| `DELETE /api/offers/:id` | admin | borrar oferta no aceptada |
| `GET/POST/DELETE /api/appointments` | autenticado | calendario |
| `GET/POST/PATCH/DELETE /api/users` | admin | usuarios |

## Diferencias con la versión completa

Esta es la edición *lite* y abierta de un CRM inmobiliario privado. Se dejaron fuera la marca del proyecto original, las cláusulas contractuales específicas, la sincronización en tiempo real, los descuentos aplicados a cuotas individuales y los límites de descargas de PDF. A cambio, se corrigieron prácticas inseguras del original: el inicio de sesión ya no se resuelve en el navegador descargando la tabla de usuarios, las contraseñas se guardan con **bcrypt** (no en Base64), la autorización se comprueba **en el servidor** y el navegador ya no habla directamente con la base de datos: todo pasa por la API.

## Documentación del curso

El código se generó íntegramente con un asistente de IA, como parte de dos actividades académicas sobre desarrollo y pruebas de software asistidos por IA. Los informes están en [`docs/`](docs/):

- `docs/Actividad1_Desarrollo_con_IA.pdf`
- `docs/Actividad2_Pruebas_con_IA.pdf`

## Licencia

[MIT](LICENSE)
