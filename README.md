# Prueba técnica Fullstack — Sistema de Tickets

## Descripción General

Aplicación web para la venta de entradas (tickets) a un evento. Los usuarios pueden registrarse, iniciar sesión, comprar tickets y visualizar sus compras. El sistema incluye un panel de administración.

---

## Stack Tecnológico

- **Frontend**: Vue 3 (Composition API) + Tailwind CSS + Vite
- **Backend**: Node.js + Express + TypeScript
- **Base de Datos**: MongoDB (Atlas o local)
- **Autenticación**: JWT (Bearer token)

---

## Estado de implementación

| Requisito | Estado |
|-----------|--------|
| Landing con tickets disponibles y precio actual | Implementado |
| Registro e inicio de sesión | Implementado |
| Compra con precio dinámico y control de stock | Implementado |
| Página de ticket (`/ticket/:id`) con acceso restringido | Implementado |
| Panel de administración (`/admin`) | Implementado |
| Búsqueda de usuarios por nombre o DNI | Implementado |
| Paginación en listas | Implementado |

---

## Estructura del proyecto

```
PruebaTecnica-Tickets/
├── client/                 # Frontend Vue 3
│   └── src/
│       ├── App.vue         # Vistas y lógica de la interfaz
│       └── style.css       # Estilos con Tailwind
├── server/                 # Backend Express
│   ├── index.ts            # Punto de entrada
│   └── src/
│       ├── domain/         # Tipos y reglas de negocio (precios)
│       ├── infrastructure/ # MongoDB, repositorios y seed
│       └── presentation/   # Rutas, middleware y app Express
├── .env.example            # Variables de entorno de referencia
└── README.md
```

---

## Requisitos previos

- Node.js 18+
- npm
- Cuenta en [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) (gratuita) o MongoDB local

---

## Instalación y configuración

### 1. Clonar el repositorio

```bash
git clone <url-del-repositorio>
cd PruebaTecnica-Tickets
```

### 2. Configurar variables de entorno

Copia el archivo de ejemplo y edítalo con tus credenciales:

```bash
cp .env.example .env
```

Variables disponibles:

| Variable | Descripción | Ejemplo |
|----------|-------------|---------|
| `MONGO_URI` | Cadena de conexión a MongoDB | `mongodb+srv://user:pass@cluster.mongodb.net/` |
| `DB_NAME` | Nombre de la base de datos | `mydb` |
| `PORT` | Puerto del backend | `3000` |
| `JWT_SECRET` | Secreto para firmar tokens JWT | `change-me-in-production` |
| `ADMIN_EMAIL` | Email del usuario admin inicial | `admin@tickets.test` |
| `ADMIN_PASSWORD` | Contraseña del admin inicial | `admin123` |
| `DNS_SERVERS` | (Opcional) DNS para `mongodb+srv` en Windows | `8.8.8.8,8.8.4.4` |

> **Nota Windows:** Si al iniciar el backend aparece `querySrv ECONNREFUSED`, descomenta `DNS_SERVERS` en tu `.env` o cambia el DNS de tu red.

### 3. Instalar dependencias

```bash
# Backend
cd server
npm install

# Frontend
cd ../client
npm install
```

---

## Ejecución en desarrollo

Necesitas **dos terminales** abiertas:

**Terminal 1 — Backend** (puerto 3000):

```bash
cd server
npm run dev
```

**Terminal 2 — Frontend** (puerto 5173):

```bash
cd client
npm run dev
```

Abre en el navegador: **http://localhost:5173**

El frontend redirige las peticiones `/api/*` al backend mediante proxy de Vite.

### Usuario administrador por defecto

Al iniciar el backend por primera vez se crea automáticamente un admin:

- **Email:** `admin@tickets.test`
- **Contraseña:** `admin123`

Puedes cambiar estos valores en `.env` antes del primer arranque.

---

## Rutas de la interfaz

| Ruta | Descripción | Acceso |
|------|-------------|--------|
| `/` | Landing: evento, stock y precio actual | Público |
| `/login` | Inicio de sesión y registro | Público |
| `/tickets` | Listado de tickets del usuario | Autenticado |
| `/ticket/:ticketId` | Detalle de un ticket | Solo dueño |
| `/admin` | Panel de administración | Solo admin |

---

## API REST

Base URL en desarrollo: `http://localhost:3000/api`

Todas las respuestas de error usan el formato `{ "error": "mensaje" }`.

### Público

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/public/event` | Información del evento, stock y precio actual |

### Autenticación

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/auth/register` | Registro de usuario |
| `POST` | `/auth/login` | Inicio de sesión |
| `GET` | `/auth/me` | Usuario de la sesión actual |

**Registro** — body:

```json
{
  "dni": "12345678",
  "email": "usuario@mail.com",
  "firstName": "Juan",
  "lastName": "Pérez",
  "password": "miPassword"
}
```

**Login** — body:

```json
{
  "email": "usuario@mail.com",
  "password": "miPassword"
}
```

Respuesta de registro/login:

```json
{
  "token": "jwt...",
  "user": {
    "id": "...",
    "dni": "12345678",
    "email": "usuario@mail.com",
    "firstName": "Juan",
    "lastName": "Pérez",
    "role": "user"
  }
}
```

Rutas protegidas requieren el header: `Authorization: Bearer <token>`

### Tickets

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/tickets` | Comprar un ticket |
| `GET` | `/tickets?page=1&limit=8` | Listar mis tickets (paginado) |
| `GET` | `/tickets/:id` | Detalle de un ticket (solo dueño) |

### Administración (rol `admin`)

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/admin/stats` | Tickets vendidos, ganancias y configuración |
| `GET` | `/admin/sales?page=1&limit=8` | Listado de ventas (paginado) |
| `PUT` | `/admin/config` | Actualizar evento, aforo y precios |

**Actualizar configuración** — body:

```json
{
  "eventName": "Evento Principal",
  "eventDate": "2026-12-31T20:00:00.000Z",
  "capacity": 100,
  "basePrice": 50,
  "increment": 2.5
}
```

### Usuarios (rol `admin`)

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/users/search?q=texto&page=1&limit=8` | Búsqueda por nombre o DNI (paginado) |

---

## Requisitos funcionales (especificación)

### 1. Landing Page

La página principal muestra la cantidad de tickets disponibles y el precio actual al cargar. El precio mostrado es exactamente el que se cobra al comprar.

### 2. Registro e Inicio de Sesión

El registro solicita: DNI, correo electrónico, nombre, apellido y contraseña.

El DNI se almacena exactamente como el usuario lo escribe. Las rutas protegidas redirigen al login si no hay sesión activa.

### 3. Compra de Tickets

Cada ticket tiene un precio dinámico que aumenta a medida que se venden más tickets.

**Fórmula de precio**:

- Precio base: configurable
- Incremento por ticket vendido: configurable
- `precio = precio_base + (tickets_vendidos × incremento)`

No se puede vender más tickets de los disponibles. Las ganancias se calculan en centavos para evitar errores de redondeo.

### 4. Página del Ticket

Cada ticket tiene una página en `/ticket/:ticketId`.

- Solo el usuario dueño del ticket puede acceder
- Muestra: código único, evento, fecha de compra, precio pagado, nombre y DNI del comprador
- La restricción aplica en la interfaz y en la API

### 5. Dashboard de Administración

El panel `/admin` solo es accesible por usuarios administradores.

Funcionalidades:

- Ver tickets vendidos y ganancias
- Ver listado de ventas: comprador, ticketId, precio pagado, hora de compra
- Configurar: aforo total, precio base, incremento

### 6. Búsqueda de Usuarios

Búsqueda por nombre o DNI con coincidencia parcial. Funciona con DNIs que contienen caracteres especiales o comienzan con cero.

### 7. Paginación

Todas las listas (tickets, ventas, usuarios) están paginadas.

---

## Entidades

- **Usuario**: DNI, email, nombre, apellido, contraseña (hash), rol (`user` | `admin`)
- **Ticket**: código único, comprador, precio pagado, fecha de compra
- **Configuración**: nombre del evento, fecha, aforo total, precio base, incremento por ticket vendido

---

## Scripts disponibles

### Backend (`server/`)

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Servidor en modo desarrollo con recarga |
| `npm start` | Servidor en producción |
| `npm run build` | Verificación de tipos TypeScript |

### Frontend (`client/`)

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Interfaz en modo desarrollo |
| `npm run build` | Build de producción |
| `npm run preview` | Vista previa del build |

---

## Notas de entrega

- No se requiere diseño complejo, pero debe ser funcional y responsivo
- Puedes usar librerías adicionales
- El uso de IA está permitido, pero debes entender el código que entregues
- Sube a un repositorio GitHub público
- Incluye `.env.example`
- Puedes crear una instancia MongoDB funcional y gratuita en https://www.mongodb.com/cloud/atlas/register
#   p r u e b a  
 