# Entorno de pruebas de Realand CRM Lite

Cuatro suites automatizadas, de la más rápida a la más completa. Todas se ejecutan en local y en GitHub Actions (`.github/workflows/ci.yml`).

| Nivel | Herramienta | Dónde | Comando | Casos |
|---|---|---|---|---|
| Unitarias | Jest 29 + ts-jest | `apps/api/src/**/*.spec.ts` | `npm run test:unit` | 55 |
| Integración | Jest + Supertest + PostgreSQL | `apps/api/test/*.int-spec.ts` | `npm run test:int` | 50 |
| Componentes web | Vitest + Testing Library + jsdom | `apps/web/src/**/*.test.ts(x)` | `npm run test:web` | 15 |
| Extremo a extremo | Playwright (Chromium escritorio y Pixel 7) | `e2e/*.spec.ts` | `npm run test:e2e` | 15 |

## 1. Instalación del entorno

```bash
# Node 20+ y PostgreSQL 14+ instalados
npm install                                  # instala api, web y @playwright/test (workspaces)
npx playwright install --with-deps chromium  # navegador para las pruebas E2E

# Bases de datos de prueba (su nombre DEBE contener "test": los scripts se niegan a borrar otras)
createuser -P realand                        # contraseña: realand
createdb -O realand realand_test             # integración
createdb -O realand realand_e2e_test         # extremo a extremo
```

Variables opcionales (valores por defecto entre paréntesis):

- `TEST_DATABASE_URL` (`postgresql://realand:realand@localhost:5432/realand_test`)
- `E2E_DATABASE_URL` (`postgresql://realand:realand@localhost:5432/realand_e2e_test`)

## 2. Ejecución

```bash
npm test             # unitarias + integración + web
npm run test:e2e     # levanta API (puerto 3100) y web (5174) y abre Chromium
npm run test:all     # todo
npm run test:cov -w @realand/api   # cobertura del backend (texto + lcov en apps/api/coverage)
npx playwright show-report         # informe HTML de la última ejecución E2E
```

> Cierra cualquier `npm run dev:web` antes de `npm run test:e2e`: Vite no permite dos servidores de desarrollo sobre el mismo proyecto a la vez.

## 3. Qué cubre cada suite

### Unitarias (sin base de datos ni red)
- **Plan de pagos** (`payment-plan.spec.ts`): suma exacta al precio final, redondeo absorbido por la última cuota, fechas mensuales con fin de mes (31 ene → 28/29 feb), descuentos %, fijo y ninguno, pago de contado, separación igual a la cuota inicial y 9 entradas inválidas.
- **Máquina de estados de la oferta** (`offer-state.spec.ts`): transiciones válidas e inválidas y la regla de "una sola oferta aceptada por lote".
- **Estado del lote** (`lot-status.spec.ts`): derivación Disponible / Ofertado / Separado / Vendido.
- **CSV** (`lots-csv.spec.ts`): comillas, comillas escapadas, BOM, CRLF, separador `;`, columnas en cualquier orden, líneas inválidas con su número, duplicados y viaje de ida y vuelta exportar → importar.
- **Guard de autenticación** (`auth.guard.spec.ts`): rutas públicas, token ausente, firmado con otra clave, vencido, válido y control de roles.

### Integración (aplicación Nest real contra PostgreSQL real)
Cada archivo arranca la aplicación con la misma configuración que producción (`configureApp`) y vacía las tablas antes de cada prueba.
- **Autenticación y roles**: login, mismo 401 para usuario inexistente o clave errónea, usuarios inactivos, todas las rutas protegidas, solo el administrador gestiona usuarios, no puede desactivarse ni borrarse a sí mismo, cambio de contraseña.
- **Lotes**: validaciones, duplicados (409), filtros, orden natural (2 antes de 10), 404/400, bloqueo de precio con ofertas, borrado, exportación e importación CSV.
- **Ofertas**: vista previa sin persistir, creación con cuotas, ciclo completo hasta *Vendido*, una sola aceptada por lote, **dos aceptaciones simultáneas (solo una gana)**, abandono que libera el lote y borra pagos, transiciones inválidas, cuotas de otra oferta, búsqueda y borrado.
- **Panel y calendario**: indicadores con datos conocidos, conversión a UTC, permisos para borrar citas.

### Componentes web (Vitest)
Formato de moneda y fechas sin desfase de zona horaria, cliente HTTP (token, errores legibles, manejo de 401), conversión del formulario de oferta, redirección a login, mensaje de error en español y menú sin "Usuarios" para asesores.

### Extremo a extremo (Playwright)
La base E2E se recrea y se siembra antes de cada ejecución (`e2e/global-setup.ts`).
- **Autenticación y roles**: redirección a login, error en español, sesión persistente, asesor sin acceso a usuarios ni edición de lotes, cierre de sesión.
- **Flujo de venta**: filtros del inventario, oferta con plan en vivo, error del API visible y botón deshabilitado, aceptación, registro de cuotas, **descarga del PDF**, lote separado, panel actualizado, abandono y borrado.
- **Administración**: CRUD de lotes con duplicado, importación CSV, alta de usuario que luego inicia sesión, citas del calendario, tema oscuro persistente.
- **Móvil**: menú lateral desde la barra superior en un Pixel 7.

## 4. Evidencias

Los registros de la última ejecución están en [`docs/evidencias/`](evidencias/):

| Archivo | Contenido |
|---|---|
| `01-api-unit.log` | 55 pruebas unitarias en verde |
| `02-api-integration.log` | 50 pruebas de integración en verde |
| `03-api-coverage.log` | Cobertura: 96,0 % sentencias · 86,7 % ramas · 95,0 % funciones · 98,1 % líneas |
| `04-web-vitest.log` | 15 pruebas de componentes en verde |
| `05-e2e-playwright.log` | 15 pruebas E2E en verde (escritorio y móvil) |
