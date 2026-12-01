# Sistema de Gestión Comercial

## Propósito
Aplicación web cliente-servidor diseñada para la administración operativa de pequeños comercios. Permite registrar y consultar clientes, gestionar inventario de mercaderías con generación automática de códigos internos y registrar ventas validadas contra el directorio de clientes y el stock disponible, con conversión automática en tiempo real de Guaraníes (PYG) a Dólares Estadounidenses (USD).

---

## Arquitectura del Sistema
El proyecto sigue una arquitectura desacoplada de tres capas:
1. **Frontend (`/frontend`):** Interfaz web responsiva con navegación lateral izquierda que consume los servicios REST del backend mediante `fetch`.
2. **Backend (`/backend`):** API REST construida en Node.js y Express que gestiona la lógica de negocio, validaciones de stock/clientes, consulta de cotización externa y sirve la interfaz estática.
3. **Base de Datos (`SQLite`):** Persistencia relacional local administrada mediante el módulo nativo `node:sqlite`.

```text
[Navegador / Frontend]  --->  (HTTP/JSON)  --->  [Backend Node.js / Express]
                                                      |               |
                                               (node:sqlite)     (HTTPS GET)
                                                      v               v
                                              [database.sqlite]  [ExchangeRate API]
```

### Tabla de Endpoints Implementados
| Método | Ruta | Propósito |
| :--- | :--- | :--- |
| `GET` | `/api/dashboard` | Obtiene métricas totales (clientes, ventas, stock) y la cotización USD/PYG. |
| `GET` | `/api/clientes` | Lista todos los clientes o filtra por nombre, apellido, documento o celular (`?q=`). |
| `GET` | `/api/clientes/documento/:doc` | Valida si un cliente existe por su número de documento antes de facturar. |
| `POST` | `/api/clientes` | Registra un nuevo cliente en SQLite validando duplicados de documento. |
| `GET` | `/api/mercaderia` | Lista los artículos disponibles en inventario con precio y stock. |
| `POST` | `/api/mercaderia` | Agrega un artículo al inventario generando automáticamente su código (`ART-XXXX`). |
| `GET` | `/api/ventas` | Lista el historial de ventas con sus montos en PYG y USD. |
| `POST` | `/api/ventas` | Registra una venta validando cliente y stock, descuenta unidades y convierte a USD. |

---

## Tecnologías
* **Frontend:** HTML5, Tailwind CSS (CDN), JavaScript (ES6+), Lucide Icons.
* **Backend:** Node.js (v22.5+ / v26), Express.js, CORS, Dotenv.
* **Base de Datos:** SQLite (módulo nativo `node:sqlite`).
* **Servicio Externo:** ExchangeRate-API (`open.er-api.com`) para cotización USD/PYG.

---

## Requisitos Previos
* **Node.js** versión 22.5 o superior instalado (requerido para `node:sqlite` nativo).
* **npm** (incluido con Node.js).
* Navegador web moderno (Chrome, Safari, Edge o Firefox).

---

## Instalación
1. Clonar el repositorio o descargar el código fuente:
   ```bash
   git clone (https://github.com/owenroman/sistema-gestion-comercial)
   cd sistema-gestion-web
   ```
2. Instalar las dependencias del backend:
   ```bash
   cd backend
   npm install
   ```

---

## Variables de Entorno
1. Dentro de la carpeta `backend/`, crear un archivo `.env` tomando como plantilla `.env.example`:
   ```bash
   cp .env.example .env
   ```
2. Configurar los valores según el entorno:
   * `PORT`: Puerto donde escuchará el servidor (por defecto `3000`).
   * `DB_PATH`: Ruta relativa del archivo SQLite (por defecto `./database.sqlite`).
   * `EXCHANGE_API_URL`: Endpoint público de cotización de monedas (`https://open.er-api.com/v6/latest/USD`).
   * `FRONTEND_URL`: Origen permitido por CORS (`*` o el dominio específico en producción).

---

## Preparación de la Base de Datos
Para generar el archivo `database.sqlite` y crear las tablas (`clientes`, `mercaderia`, `ventas`) antes de iniciar:
```bash
cd backend
npm run init-db
```
*(Nota: El servidor también ejecuta esta verificación automáticamente al arrancar).*

---

## Comandos de Arranque
Iniciar el servidor (sirve tanto la API REST como el frontend):
```bash
cd backend
npm start
```

---

## Acceso Local y Desplegado
* **Entorno Local:**
  * Aplicación Web: `http://localhost:3000`
  * API Resumen: `http://localhost:3000/api/dashboard`
* **Entorno Desplegado (Producción):**
  * Aplicación Web: `https://sistema-gestion-comercial-hjuv.onrender.com`
  * API Resumen: `https://sistema-gestion-comercial-hjuv.onrender.com/api/dashboard`

---

## Funciones (Estado Real)
* **Implementadas:**
  * Panel principal con conteo en tiempo real y cotización USD/PYG desde API externa.
  * Alta y búsqueda de clientes (nombre, apellido, documento, celular) con persistencia en SQLite.
  * Alta y consulta de inventario con generación automática de código interno y precio unitario.
  * Registro de ventas integrado: valida existencia del cliente por documento (con modal de redirección a alta de cliente si no existe), selecciona artículos del inventario, descuenta stock automáticamente y calcula el equivalente en USD.
* **Parciales / Futuras:**
  * Edición y eliminación (`PUT` / `DELETE`) de clientes y artículos.
  * Autenticación de usuarios y control de roles.

---

## Limitaciones
* **Persistencia en despliegues gratuitos:** Al desplegar en plataformas gratuitas con sistema de archivos efímero (como Render Free Tier), el archivo `database.sqlite` se reinicia si el contenedor entra en suspensión por inactividad.
* **Dependencia de red para cotización:** Si la API externa de tipo de cambio no responde o no hay conexión a Internet, el sistema aplica una tasa de respaldo configurada en el servidor (`7800 PYG`).
