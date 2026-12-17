# API de KeKeYa — Plataforma de Delivery

Documentación técnica de la API REST de **KeKeYa**, backend para la gestión de comercios, catálogos de productos, pedidos, empleados, ubicaciones, tarjetas y reseñas.

---

## Tabla de contenidos

- [Requisitos e inicio rápido](#requisitos-e-inicio-rápido)
- [Configuración y convenciones generales](#configuración-y-convenciones-generales)
- [Autenticación, JWT y roles](#autenticación-jwt-y-roles)
- [Gestión de imágenes](#gestión-de-imágenes)
- [Códigos de respuesta HTTP](#códigos-de-respuesta-http)
- [Endpoints de la API](#endpoints-de-la-api)
  - [Estado del servidor](#0-estado-del-servidor)
  - [1. Usuarios](#1-usuarios-apiusuarios)
  - [2. Empleados](#2-empleados-apiusuariosempleados)
  - [3. Categorías](#3-categorías-apicategorias)
  - [4. Negocios](#4-negocios-apinegocios)
  - [5. Productos](#5-productos-apiproductos)
  - [6. Pedidos](#6-pedidos-apipedidos)
  - [7. Reseñas](#7-reseñas-apiresenas)
  - [8. Tarjetas](#8-tarjetas-apitarjetas)
  - [9. Horarios](#9-horarios-apihorarios)
  - [10. Ubicaciones de negocios](#10-ubicaciones-de-negocios-apiubicacionesnegocios)
  - [11. Ubicaciones de usuarios](#11-ubicaciones-de-usuarios-apiubicacionesusuarios)

---

## Requisitos e inicio rápido

### Stack tecnológico
- **Runtime:** Node.js
- **Framework:** Express 5
- **Base de datos:** MySQL (`mysql2/promise`)
- **Autenticación:** JWT (`jsonwebtoken`) + `bcrypt`
- **Carga de archivos:** `express-fileupload`

### Variables de entorno (`.env`) necesarias.

### Scripts disponibles

```bash
# Instalar dependencias
npm install

# Desarrollo (con nodemon)
npm run dev

# Producción
npm start
```

Por defecto, el servidor escucha en `http://localhost:3000` (o el valor definido en `PORT`).

---

## Configuración y convenciones generales

- **URL base de la API:** `http://localhost:3000/api`
- **Archivos estáticos:** las imágenes subidas se sirven públicamente desde `/uploads/<entidad>/<archivo>`.
- **Formatos de petición:** `application/json`, `application/x-www-form-urlencoded` y `multipart/form-data` (en endpoints que admiten imágenes).
- **CORS:** habilitado globalmente.
- **Bloqueo de emojis:** existe un middleware global (`bloquearEmojisEnBody`) que rechaza con `400` cualquier petición cuyo `body` contenga emojis en strings, objetos o arreglos.
- **Eliminación lógica (Soft Delete):** las tablas `usuarios`, `categorias`, `negocios`, `productos`, `pedidos` y `resenas` utilizan el campo `eliminado` (`0` activo, `1` eliminado). Los `DELETE` sobre estas entidades actualizan `eliminado = 1` (en lugar de borrar filas), excepto `tarjetas` y `ubicaciones_usuarios` que realizan borrado físico.

---

## Autenticación, JWT y roles

Las rutas protegidas utilizan el middleware `validarUsuario(rolesPermitidos)` y requieren enviar el token JWT en el header `Authorization`:

```http
Authorization: Bearer <token>
```

El token se obtiene mediante `POST /api/usuarios/login`, tiene una vigencia de **24 horas** e incluye el siguiente payload:

| Campo | Descripción |
|---|---|
| `id` | ID del usuario autenticado |
| `email` | Correo electrónico del usuario |
| `rol_id` | ID del rol asignado |

### Roles del sistema (`rol_id`)

| `rol_id` | Rol | Responsabilidad principal |
|---|---|---|
| `1` | Administrador | Administración de usuarios, categorías globales y moderación de reseñas |
| `2` | Vendedor | Creación y gestión de negocios, horarios, ubicaciones, productos, pedidos y empleados |
| `3` | Empleado | Gestión de pedidos, productos y respuesta a solicitudes laborales de negocios |
| `4` | Cliente | Gestión de ubicaciones personales y tarjetas, realización de pedidos y publicación de reseñas |

### Errores de autenticación/autorización

| Código | Respuesta | Motivo |
|---|---|---|
| `401` | `{ "error": "token no proporcionado" }` | Falta el header `Authorization` |
| `403` | `{ "error": "No tienes permisos para realizar esta acción" }` | El rol del usuario no está habilitado para la ruta |
| `403` | `{ "error": "Token inválido" }` | El token expiró, fue alterado o es incorrecto |

---

## Gestión de imágenes

Los endpoints con soporte de imágenes reciben el archivo en `multipart/form-data` bajo el campo **`imagen`**.

- **Extensiones permitidas:** `.jpg`, `.jpeg`, `.png`, `.webp`
- **Tamaño máximo:** `5 MB`
- **Almacenamiento:** `uploads/<entidad>/<entidad>-<id>-<timestamp>.<ext>`
- **URL pública almacenada en BD:** `/uploads/<entidad>/<archivo>`
- **Entidades con soporte:** `usuarios`, `negocios`, `productos`, `resenas`

---

## Códigos de respuesta HTTP

| Código | Significado |
|---|---|
| `200` | Operación exitosa |
| `201` | Recurso creado correctamente |
| `400` | Datos faltantes, inválidos, con emojis, negocio cerrado o producto no disponible |
| `401` | No autenticado (sin token o credenciales inválidas) |
| `403` | Acceso denegado / rol o permisos insuficientes / token inválido |
| `404` | Recurso no encontrado |
| `409` | Conflicto (email o DNI duplicado, o vinculación existente) |
| `413` | Archivo supera el límite de 5 MB |
| `500` | Error interno del servidor |

---

## Endpoints de la API

### 0. Estado del servidor

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/` | Pública | Verifica que el servidor esté activo. Responde `"Bienvenidos a la api de KeKeYa!"` |

---

### 1. Usuarios (`/api/usuarios`)

#### Resumen de endpoints

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `POST` | `/api/usuarios/login` | Pública | Inicia sesión y devuelve usuario + token JWT |
| `GET` | `/api/usuarios` | Admin (`1`) | Lista usuarios paginados y filtrados por rol |
| `POST` | `/api/usuarios` | Pública | Registra un nuevo usuario (`rol_id`: 2, 3 o 4) |
| `PUT` | `/api/usuarios` | Roles `2, 3, 4` | Actualiza perfil e imagen del usuario autenticado |
| `PUT` | `/api/usuarios/estado/:id` | Admin (`1`) | Activa o desactiva un usuario (`eliminado` booleano) |
| `DELETE` | `/api/usuarios/:id` | Admin (`1`) | Da de baja lógica (`eliminado = 1`) a un usuario |

#### Detalle de endpoints

- **`POST /api/usuarios/login`**
  - **Body (JSON):** `{ "email": "string", "password": "string" }`
  - **Respuesta `200`:** `{ "user": { ... }, "token": "<jwt>" }`
  - **Error `401`:** `{ "error": "Este email no existe" }` (aplica también si `eliminado == 1`) o `{ "error": "Contraseña incorrecta" }`.

- **`GET /api/usuarios`** *(Rol `1`)*
  - **Query params:**
    - `rol_id` (**obligatorio**): `2`, `3` o `4`
    - `pagina` (opcional, default `1`): entero > 0
    - `limit` (opcional, default `10`): entero > 0
    - `busqueda` (opcional): filtra por `nombre`, `apellido`, nombre completo, `email` o `dni`
    - `fechaDesde` / `fechaHasta` (opcional): rango sobre `created_at`
    - `estado` (opcional, default `"todos"`): `"0"` (activos), `"1"` (eliminados) o `"todos"`
    - `ordenarPor` (opcional, default `"nombre"`): `"nombre"`, `"apellido"`, `"email"`, `"dni"`, `"created_at"`, `"eliminado"`
    - `orden` (opcional, default `"ASC"`): `"ASC"` o `"DESC"`
  - **Respuesta `200`:** Objeto paginado con `pagina`, `limit`, `cantidadRegistros`, `totalPaginas`, `offset`, filtros aplicados y `data` (sin `password_hash`).

- **`POST /api/usuarios`**
  - **Body (`multipart/form-data` o JSON):**
    - Obligatorios: `nombre`, `apellido`, `dni` (numérico, mínimo 8 dígitos), `email`, `fecha_nacimiento` (fecha válida no futura), `password` (mínimo 5 caracteres), `rol_id` (`2`, `3` o `4`).
    - Archivo opcional: `imagen`.
  - **Notas:** Los usuarios con `rol_id` `2` (Vendedor) o `3` (Empleado) se crean inicialmente con `eliminado = 1` (desactivados). La contraseña se almacena cifrada con `bcrypt`.
  - **Respuesta `201`:** `{ "message": "Usuario creado con éxito", "id": <number> }`
  - **Error `409`:** `{ "error": "Ya existe un usuario con ese email o DNI." }`

- **`PUT /api/usuarios`** *(Roles `2, 3, 4` — edita el propio perfil mediante el token)*
  - **Body (`multipart/form-data` o JSON):** `nombre`, `apellido`, `fecha_nacimiento` (obligatorios). Archivo opcional: `imagen`.
  - **Respuesta `200`:** `{ "message": "Usuario actualizado con éxito" }` (incluye `"imagen_url"` si se subió imagen).

- **`PUT /api/usuarios/estado/:id`** *(Rol `1`)*
  - **Body (JSON):** `{ "eliminado": true | false }`
  - **Restricción:** Un administrador no puede desactivar su propia cuenta (`403`).
  - **Respuesta `200`:** `{ "message": "Estado del usuario actualizado con éxito", "eliminado": <boolean> }`

- **`DELETE /api/usuarios/:id`** *(Rol `1`)*
  - **Respuesta `200`:** `{ "message": "Usuario eliminado con éxito" }`

---

### 2. Empleados (`/api/usuarios/empleados`)

#### Resumen de endpoints

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/api/usuarios/empleados/solicitudes` | Empleado (`3`) | Lista todas las solicitudes laborales del empleado autenticado |
| `GET` | `/api/usuarios/empleados/solicitudes/:id_negocio` | Vendedor (`2`) | Lista las solicitudes enviadas para un negocio del vendedor |
| `GET` | `/api/usuarios/empleados/:id_negocio` | Vendedor (`2`) | Lista empleados aceptados y paginados de un negocio |
| `POST` | `/api/usuarios/empleados/solicitud` | Vendedor (`2`) | Envía una solicitud de vinculación a un empleado por email |
| `PUT` | `/api/usuarios/empleados/respuesta` | Empleado (`3`) | Acepta o rechaza una solicitud pendiente |
| `PUT` | `/api/usuarios/empleados/desvincular` | Vendedor (`2`) | Desvincula (`estado = 'expulsada'`) a un empleado aceptado |

#### Detalle de endpoints

- **`GET /api/usuarios/empleados/solicitudes`** *(Rol `3`)*
  - Devuelve arreglo con `id_solicitud`, `estado` (`pendiente`, `aceptada`, `rechazada`, `expulsada`), `created_at`, `id_negocio`, `nombre_negocio`, `imagen_url`, `numero_contacto`, `biografia`, `nombre_vendedor`, `apellido_vendedor`.

- **`GET /api/usuarios/empleados/solicitudes/:id_negocio`** *(Rol `2` dueño del negocio)*
  - Devuelve arreglo con `id_solicitud`, `estado`, `created_at`, `id_empleado`, `nombre`, `apellido`, `email`, `imagen_url`.

- **`GET /api/usuarios/empleados/:id_negocio`** *(Rol `2` dueño del negocio)*
  - **Query params:** `pagina` (default `1`), `limit` (default `6`).
  - **Respuesta `200`:** `{ "empleados": [...], "total": <number>, "pagina": <number>, "totalPaginas": <number> }`

- **`POST /api/usuarios/empleados/solicitud`** *(Rol `2`)*
  - **Body (JSON):** `{ "email": "empleado@mail.com", "id_negocio": 1 }`
  - **Validaciones:** El negocio debe pertenecer al vendedor, el usuario destino debe estar activo con `rol_id = 3` y no debe existir una vinculación previa (`409` si ya existe).
  - **Respuesta `200`:** `{ "message": "Solicitud enviada correctamente" }`

- **`PUT /api/usuarios/empleados/respuesta`** *(Rol `3`)*
  - **Body (JSON):** `{ "id_negocio": 1, "respuesta": "aceptada" | "rechazada" }`
  - **Respuesta `200`:** `{ "message": "Te has vinculado correctamente al negocio" }` o `{ "message": "Has rechazado la solicitud correctamente" }`

- **`PUT /api/usuarios/empleados/desvincular`** *(Rol `2`)*
  - **Body (JSON):** `{ "email": "empleado@mail.com", "id_negocio": 1 }`
  - **Respuesta `200`:** `{ "message": "Empleado desvinculado correctamente del negocio" }`

---

### 3. Categorías (`/api/categorias`)

#### Resumen de endpoints

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/api/categorias` | Pública | Lista categorías activas paginadas y filtrables |
| `POST` | `/api/categorias` | Admin (`1`) | Crea una categoría |
| `PUT` | `/api/categorias/:id` | Admin (`1`) | Modifica el nombre de una categoría |
| `DELETE` | `/api/categorias/:id` | Admin (`1`) | Elimina lógicamente una categoría |

#### Detalle de endpoints

- **`GET /api/categorias`**
  - **Query params:** `pagina` (default `1`), `limit` (default `10`), `busqueda` (filtra por `nombre_cat`), `orden` (`"ASC"` o `"DESC"`, default `"ASC"`).
  - **Respuesta `200`:** `{ "pagina", "limit", "cantidadRegistros", "totalPaginas", "offset", "orden", "data": [{ "nombre_cat", "id" }] }`

- **`POST /api/categorias`** *(Rol `1`)*
  - **Body (JSON):** `{ "nombre": "Bebidas" }`
  - **Respuesta `201`:** `{ "message": "Categoría creada exitosamente", "categoria": { "id": <number>, "nombre": "Bebidas" } }`

- **`PUT /api/categorias/:id`** *(Rol `1`)*
  - **Body (JSON):** `{ "nombre": "Nuevo nombre" }`
  - **Respuesta `200`:** `{ "message": "Categoría actualizada exitosamente" }`

- **`DELETE /api/categorias/:id`** *(Rol `1`)*
  - **Respuesta `200`:** `{ "message": "Categoría eliminada exitosamente" }`

---

### 4. Negocios (`/api/negocios`)

#### Resumen de endpoints

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/api/negocios` | Pública | Lista negocios activos con su ubicación y horarios |
| `GET` | `/api/negocios/:id` | Pública | Obtiene un negocio específico con ubicación y horarios |
| `POST` | `/api/negocios` | Vendedor (`2`) | Crea un negocio junto a su ubicación, horarios e imagen |
| `PUT` | `/api/negocios/:id` | Vendedor (`2`) | Actualiza datos básicos e imagen de un negocio propio |
| `DELETE` | `/api/negocios/:id` | Vendedor (`2`) | Elimina lógicamente un negocio y sus productos |

#### Detalle de endpoints

- **`GET /api/negocios`**
  - **Query params:**
    - `limit` (opcional): entero > 0
    - `user_vendedor` (opcional): entero > 0, filtra por vendedor
    - `busqueda` (opcional): busca en `nombre` y `biografia`
    - `estado` (opcional, default `"todos"`): `"todos"`, `"abierto"` o `"cerrado"` (evaluado según día y hora actual del servidor)
    - `ordenarPor` (opcional, default `"nombre"`): `"nombre"`, `"horario_apertura"`, `"horario_cierre"`
    - `orden` (opcional, default `"ASC"`): `"ASC"` o `"DESC"`
  - **Respuesta `200`:** Arreglo de negocios con `horarios` (arreglo) y `ubicaciones` (objeto o `null`).

- **`GET /api/negocios/:id`**
  - **Respuesta `200`:** Objeto negocio con `horarios` (arreglo) y `ubicacion` (objeto o `null`).

- **`POST /api/negocios`** *(Rol `2` — operación transaccional)*
  - **Body (`multipart/form-data` o JSON):**
    - Datos del negocio: `nombre` (obligatorio), `numero_contacto` (opcional), `biografia` (opcional).
    - Datos de ubicación (en el mismo nivel del body): `nombre_direccion`, `provincia`, `ciudad`, `calle`, `numero` (obligatorios), `num_dpto`, `piso`, `referencia` (opcionales).
    - `horarios`: arreglo de objetos (o string JSON si se envía por `form-data`). Cada objeto debe contener `dia` (`"L"`, `"MA"`, `"MI"`, `"J"`, `"V"`, `"S"`, `"D"`), `horario_apertura`, `horario_clausura` y `activo`.
    - Archivo opcional: `imagen`.
  - **Ejemplo de `horarios`:**
    ```json
    [
      { "dia": "L", "horario_apertura": "09:00:00", "horario_clausura": "21:00:00", "activo": true },
      { "dia": "MA", "horario_apertura": "09:00:00", "horario_clausura": "21:00:00", "activo": true }
    ]
    ```
  - **Respuesta `201`:** `{ "message": "Negocio creado con éxito", "id": <number>, "ubicacionId": <number>, "imagenUrl": "/uploads/negocios/..." | null }`

- **`PUT /api/negocios/:id`** *(Rol `2` dueño del negocio)*
  - **Body (`multipart/form-data` o JSON):** `nombre` (obligatorio), `numero_contacto` (opcional), `biografia` (opcional). Archivo opcional: `imagen`.
  - **Respuesta `200`:** `{ "message": "Negocio actualizado con éxito" }`

- **`DELETE /api/negocios/:id`** *(Rol `2` dueño del negocio)*
  - Realiza baja lógica del negocio y de todos sus productos asociados (`eliminado = 1`).
  - **Respuesta `200`:** `{ "message": "Negocio eliminado con éxito" }`

---

### 5. Productos (`/api/productos`)

#### Resumen de endpoints

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/api/productos` | Pública | Lista productos activos con filtros y ordenamiento |
| `GET` | `/api/productos/:id` | Pública | Obtiene un producto activo por su ID |
| `POST` | `/api/productos` | Vendedor (`2`), Empleado (`3`) | Crea un producto en un negocio autorizado |
| `PUT` | `/api/productos/:id` | Roles `1, 2, 3` | Actualiza un producto de un negocio autorizado |
| `DELETE` | `/api/productos/:id` | Roles `1, 2, 3` | Da de baja lógica a un producto |

#### Detalle de endpoints

- **`GET /api/productos`**
  - **Query params:**
    - `limit` (opcional): entero > 0
    - `busqueda` (opcional): busca en nombre/descripción del producto o nombre del negocio
    - `categoria_id` (opcional): entero > 0
    - `precioMin`, `precioMax` (opcionales): números >= 0 (`precioMin <= precioMax`)
    - `ordenarPor` (opcional, default `"nombre"`): `"precio"`, `"nombre"`, `"puntuacion_media"`, `"created_at"`
    - `orden` (opcional, default `"ASC"`): `"ASC"` o `"DESC"`
  - **Respuesta `200`:** Arreglo de productos de negocios activos (incluye `negocio_nombre`).

- **`GET /api/productos/:id`**
  - **Respuesta `200`:** Objeto del producto activo.

- **`POST /api/productos`** *(Roles `2, 3` con permiso sobre `negocio_id`)*
  - **Body (`multipart/form-data` o JSON):**
    - Obligatorios: `nombre`, `precio` (>= 0), `categoria_id` (> 0), `negocio_id` (> 0).
    - Opcionales: `puntuacion_media` (0 a 5, default `0`), `esta_disponible` (`"0"`, `"1"` o `null`), `descripcion`.
    - Archivo opcional: `imagen`.
  - **Respuesta `201`:** `{ "message": "Producto creado con éxito", "id": <number> }`

- **`PUT /api/productos/:id`** *(Roles `1, 2, 3` con permiso sobre el negocio del producto)*
  - **Body (`multipart/form-data` o JSON):**
    - Obligatorios: `nombre`, `precio` (>= 0), `categoria_id` (> 0), `negocio_id` (> 0, debe coincidir con el del producto).
    - Opcionales: `puntuacion_media` (0 a 5), `esta_disponible` (`0`, `1`, `true`, `false`, `"0"`, `"1"`, `"true"`, `"false"`, `null`), `descripcion`.
    - Archivo opcional: `imagen`.
  - **Respuesta `200`:** `{ "message": "Producto actualizado con éxito" }`

- **`DELETE /api/productos/:id`** *(Roles `1, 2, 3` con permiso sobre el negocio del producto)*
  - **Respuesta `200`:** `{ "message": "Producto eliminado con éxito" }`

---

### 6. Pedidos (`/api/pedidos`)

#### Resumen de endpoints

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/api/pedidos` | Roles `1, 2, 3` | Lista pedidos activos de un negocio |
| `GET` | `/api/pedidos/paginar` | Roles `1, 2, 3` | Lista pedidos paginados de un negocio con sus detalles |
| `GET` | `/api/pedidos/mis-pedidos` | Cliente (`4`) | Lista los pedidos del cliente autenticado con sus detalles |
| `GET` | `/api/pedidos/historial` | Roles `1, 2, 3` | Historial paginado, filtrable y ordenado de pedidos de un negocio |
| `GET` | `/api/pedidos/:id` | Roles `1, 2, 3, 4` | Obtiene un pedido específico junto con sus detalles |
| `POST` | `/api/pedidos` | Cliente (`4`) | Crea un pedido en un negocio abierto con productos disponibles |
| `PUT` | `/api/pedidos/:id` | Vendedor (`2`), Empleado (`3`) | Actualiza el estado de un pedido activo |
| `DELETE` | `/api/pedidos/:id` | Roles `1, 2, 3` | Da de baja lógica (`eliminado = 1`) a un pedido |

#### Detalle de endpoints

- **`GET /api/pedidos`** *(Roles `1, 2, 3`)*
  - **Parámetro obligatorio:** `negocio_id` (> 0, por query o body).
  - **Respuesta `200`:** Arreglo de pedidos activos con `cliente_nombre` y `cliente_apellido`.

- **`GET /api/pedidos/paginar`** *(Roles `1, 2, 3`)*
  - **Parámetros:** `negocio_id` (obligatorio, por query o body), `pagina` (query, default `1`), `limit` (query, default `10`).
  - **Respuesta `200`:** `{ "pagina", "limit", "cantidadRegistros", "totalPaginas", "data": [...] }` (cada pedido incluye `detalles` con `producto_nombre` y `producto_imagen`).

- **`GET /api/pedidos/mis-pedidos`** *(Rol `4`)*
  - **Respuesta `200`:** Arreglo de pedidos activos del usuario autenticado (`ORDER BY id DESC`), incluyendo `negocio_nombre`, `negocio_imagen` y `detalles`.

- **`GET /api/pedidos/historial`** *(Roles `1, 2, 3`)*
  - **Parámetro obligatorio:** `negocio_id` (> 0, por query o body).
  - **Query params opcionales:**
    - `pagina` (default `1`), `limit` (default `10`)
    - `busqueda` (busca por `id` de pedido, `nombre` o `apellido` del cliente)
    - `estado` (default `"todos"`; `"rechazado"` incluye `eliminado = 1 OR estado = 'rechazado'`)
    - `totalMin`, `totalMax` (rango sobre `total_calculado`)
    - `horaDesde`, `horaHasta` (formato de hora sobre `TIME(created_at)`)
    - `ordenarPor` (`"id"`, `"cliente"`, `"total"`, `"estado"`; default `"id"`)
    - `orden` (`"ASC"` o `"DESC"`, default `"DESC"`)
  - **Respuesta `200`:** `{ "pagina", "limit", "offset", "cantidadRegistros", "totalPaginas", "data": [...] }` (cada pedido incluye `total_calculado` y `detalles`).

- **`GET /api/pedidos/:id`** *(Roles `1, 2, 3, 4`)*
  - **Respuesta `200`:** Objeto del pedido junto con su arreglo `detalles`.

- **`POST /api/pedidos`** *(Rol `4`)*
  - **Body (JSON):**
    ```json
    {
      "negocio_id": 1,
      "productos": [
        { "producto_id": 10, "cantidad": 2 },
        { "producto_id": 12, "cantidad": 1 }
      ]
    }
    ```
  - **Validaciones:** El servidor verifica que el negocio esté abierto en el día y horario actual (`negocioEstaAbierto`), que todos los productos existan, estén disponibles (`esta_disponible = 1`) y pertenezcan al `negocio_id`. El `precio_unitario` se obtiene desde la base de datos y el pedido inicia con estado `'entrante'`.
  - **Respuesta `201`:** `{ "message": "Pedido creado con éxito", "id": <number>, "detalles": { "message", "registrosInsertados", "primerIdGenerado" } }`

- **`PUT /api/pedidos/:id`** *(Roles `2, 3`)*
  - **Body (JSON):** `{ "estado": "en_preparacion" }`
  - **Respuesta `200`:** `{ "message": "Estado del pedido actualizado con éxito" }`

- **`DELETE /api/pedidos/:id`** *(Roles `1, 2, 3`)*
  - **Respuesta `200`:** `{ "message": "Pedido eliminado con éxito" }`

---

### 7. Reseñas (`/api/resenas`)

#### Resumen de endpoints

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/api/resenas` | Pública | Lista reseñas activas paginadas (filtrable por producto) |
| `POST` | `/api/resenas` | Cliente (`4`) | Publica una reseña sobre un producto |
| `PUT` | `/api/resenas/:id` | Cliente (`4`) | Modifica una reseña propia |
| `DELETE` | `/api/resenas/:id` | Admin (`1`) | Elimina lógicamente una reseña |

#### Detalle de endpoints

- **`GET /api/resenas`**
  - **Query params:** `pagina` (default `1`), `limit` (default `10`), `producto_id` (opcional, entero > 0).
  - **Respuesta `200`:** `{ "data": [...], "total": <number>, "pagina": <number>, "limit": <number>, "totalPaginas": <number> }` (incluye `nombre_cliente`, `img_perfil`, `img_comentario`, `nombre_producto`, `nombre_negocio`).

- **`POST /api/resenas`** *(Rol `4`)*
  - **Body (`multipart/form-data` o JSON):**
    - `puntuacion`: número entre `1` y `5` (obligatorio)
    - `producto_id`: ID del producto (> 0, obligatorio)
    - `texto`: máximo 200 caracteres (obligatorio si no se adjunta `imagen`)
    - `imagen`: archivo opcional (obligatorio si no se envía `texto`)
  - **Respuesta `201`:** `{ "message": "Reseña creada con éxito", "id": <number> }`

- **`PUT /api/resenas/:id`** *(Rol `4` autor de la reseña)*
  - **Body (`multipart/form-data` o JSON):** `puntuacion` (`1` a `5`), `texto` (máximo 200 caracteres) y archivo opcional `imagen` (al menos `texto` o `imagen` debe estar presente).
  - **Respuesta `200`:** `{ "message": "Reseña actualizada con éxito" }`

- **`DELETE /api/resenas/:id`** *(Rol `1`)*
  - **Respuesta `200`:** `{ "message": "Reseña eliminada con éxito" }`

---

### 8. Tarjetas (`/api/tarjetas`)

Todas las rutas de tarjetas requieren rol **Cliente (`4`)** y operan únicamente sobre las tarjetas del usuario autenticado.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/api/tarjetas` | Cliente (`4`) | Lista las tarjetas guardadas del usuario (`predeterminada DESC, id DESC`) |
| `POST` | `/api/tarjetas` | Cliente (`4`) | Crea una tarjeta simulada |
| `PUT` | `/api/tarjetas/:id` | Cliente (`4`) | Actualiza una tarjeta existente del usuario |
| `DELETE` | `/api/tarjetas/:id` | Cliente (`4`) | Elimina físicamente una tarjeta del usuario |

- **Body para `POST` y `PUT` (JSON):**
  ```json
  {
    "marca": "Visa",
    "alias": "Personal",
    "titular": "Juan Pérez",
    "digitos": "1234",
    "mes_vencimiento": 12,
    "anio_vencimiento": 2029,
    "predeterminada": true
  }
  ```
- **Validaciones:**
  - `marca`: `"Visa"` o `"Mastercard"`.
  - `mes_vencimiento`: entero entre `1` y `12`.
  - `anio_vencimiento`: entero entre `2000` y `2099`.
  - `predeterminada`: booleano (`true` o `false`, default `false`). Al establecer una en `true`, las demás tarjetas del usuario pasan a `false`.

---

### 9. Horarios (`/api/horarios`)

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `PUT` | `/api/horarios/modificarHorarios/:negocio_id` | Vendedor (`2`) | Actualiza los horarios de uno o más días de un negocio propio |

- **Body (JSON):**
  ```json
  {
    "horarios": [
      {
        "dia": "L",
        "horario_apertura": "09:00",
        "horario_clausura": "21:00",
        "activo": true
      }
    ]
  }
  ```
- **Validaciones:**
  - `dia`: `"L"`, `"MA"`, `"MI"`, `"J"`, `"V"`, `"S"`, `"D"`.
  - `horario_apertura` y `horario_clausura`: formato `HH:MM` o `HH:MM:SS` (`horario_clausura` debe ser posterior a `horario_apertura`).
  - `activo`: booleano o `0`/`1`.
- **Respuesta `200`:** `{ "message": "Horarios actualizados con éxito", "dias_actualizados": <number> }`

---

### 10. Ubicaciones de negocios (`/api/ubicacionesNegocios`)

*(Nota: la creación de la ubicación de un negocio se realiza de forma transaccional al crear el negocio en `POST /api/negocios`.)*

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/api/ubicacionesNegocios` | Pública | Lista todas las ubicaciones o filtra por `?negocio_id=<id>` |
| `PUT` | `/api/ubicacionesNegocios/:id` | Vendedor (`2`) | Actualiza la ubicación de un negocio perteneciente al vendedor |

- **Body para `PUT /api/ubicacionesNegocios/:id` (JSON):**
  - Obligatorios (todos `string`): `nombre_direccion`, `provincia`, `ciudad`, `calle`, `numero`.
  - Opcionales (`string` o `null`): `num_dpto`, `piso`, `referencia`.
- **Respuesta `200`:** `{ "message": "Ubicación del negocio actualizada con éxito" }`

---

### 11. Ubicaciones de usuarios (`/api/ubicacionesUsuarios`)

Todas las rutas requieren rol **Cliente (`4`)** y operan únicamente sobre las direcciones del usuario autenticado.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/api/ubicacionesUsuarios` | Cliente (`4`) | Lista las ubicaciones del usuario autenticado |
| `POST` | `/api/ubicacionesUsuarios` | Cliente (`4`) | Crea una nueva dirección para el usuario |
| `PUT` | `/api/ubicacionesUsuarios/:id` | Cliente (`4`) | Actualiza una dirección del usuario |
| `DELETE` | `/api/ubicacionesUsuarios/:id` | Cliente (`4`) | Elimina físicamente una dirección del usuario |

- **Body para `POST` y `PUT` (JSON):** `nombre_direccion`, `provincia`, `ciudad`, `calle`, `numero`, `num_dpto`, `piso`, `referencia`.
- **Respuestas:**
  - `POST`: `201` `{ "message": "Ubicación del usuario creada con éxito", "id": <number> }`
  - `PUT`: `200` `{ "message": "Ubicación del usuario actualizada con éxito" }`
  - `DELETE`: `200` `{ "message": "Ubicación del usuario eliminada con éxito" }`
