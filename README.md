# Plataforma de Delivery

## Documentación de la API de KeKeYa

## Convenciones generales

La API sigue la estructura `url/entidad`. Todos los métodos HTTP de una entidad se envían a la misma ruta base. El identificador del registro se recibe por la URL (`url/entidad/:id`). Los datos para crear o modificar se envían en el cuerpo de la petición, normalmente en formato JSON.

### Tabla 1. Convenciones de las rutas y los métodos HTTP

| Método | Ruta | Acción |
|---|---|---|
| POST | `url/entidad` | Crea un registro |
| GET | `url/entidad` | Lista los registros |
| PUT | `url/entidad/:id` | Actualiza un registro por su ID |
| DELETE | `url/entidad/:id` | Elimina un registro por su ID (soft delete) |

### Tabla 2. Códigos de respuesta utilizados

| Código | Significado |
|---|---|
| 200 | Operación exitosa |
| 201 | Registro creado correctamente |
| 400 | Datos inválidos o faltantes |
| 404 | Registro no encontrado |
| 409 | Conflicto, por ejemplo correo ya registrado |
| 500 | Error interno del servidor |

Las tablas que poseen el campo `eliminado` (`usuarios`, `negocios`, `productos`, `resenas`) usan eliminación lógica. El método DELETE cambia `eliminado` a `true` y los registros eliminados no se devuelven en las consultas GET. Los campos `id` y `created_at` los genera el servidor y nunca se reciben desde el front.

## Token

El token es una credencial digital que el servidor entrega al usuario cuando inicia sesión. Su contenido incluye:

| Campo | Qué guarda |
|---|---|
| `id` | ID del usuario que inició sesión |
| `email` | Correo del usuario |
| `rol` | Rol del usuario |

## Middlewares

- `autenticacionToken (Autenticación)`: verifica que el usuario tenga un token válido para acceder a las rutas protegidas de la API.
- `autorizacionRol (Autorización)`: comprueba que el usuario tenga el rol y los permisos necesarios para realizar la operación.

## 1. Usuarios

Ruta base: `url/usuarios`

### Tabla 3. Métodos CRUD de la entidad usuarios

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| POST | `url/usuarios` | Body: `nombre`, `apellido`, `email`, `fecha_nacimiento`, `password`, `rol_id`. Archivo: `img_perfil` | 201. Usuario creado con `id`, `nombre`, `apellido`, `email`, `fecha_nacimiento`, `rol_id`, `imagen_url`, `token` y `created_at`. Error 409 si el email ya existe | Crea un usuario |
| GET | `url/usuarios` | Nada | 200. Lista de usuarios sin `password_hash` | Devuelve todos los usuarios |
| GET | `url/usuarios/empleados` | Nada | 200. Lista los empleados de los negocios del vendedor | Permite al vendedor administrar a sus empleados |
| GET | `url/usuarios/empleados/solicitudes` | Nada | Lista todas las solicitudes pendientes del empleado | Permite al empleado gestionar sus solicitudes |
| POST | `url/usuarios/login` | Body: `email`, `password` | Token y datos del usuario | Devuelve los datos del usuario si las credenciales son válidas |
| POST | `url/usuarios/empleados/solicitud` | Body: `email` del empleado e `id_negocio` | 200. Mensaje de confirmación | Permite al vendedor enviar una solicitud a un empleado |
| PUT | `url/usuarios/empleados/respuesta` | Body: `id_negocio`, `respuesta` | 200. Mensaje de confirmación | Permite al empleado aceptar o rechazar una solicitud |
| PUT | `url/usuarios/empleados/desvincular` | Body: `email` del empleado e `id_negocio` | 200. Mensaje de confirmación | Desvincula al empleado de un negocio |
| PUT | `url/usuarios/:id` | URL: `id`. Archivo: `img_perfil`. Body: `nombre`, `apellido`, `email`, `fecha_nacimiento`, `password` | 200. Usuario actualizado. Error 404 si no existe | Actualiza un usuario |
| DELETE | `url/usuarios/:id` | URL: `id` | 200. Mensaje de confirmación mediante eliminación lógica | Elimina un usuario |

La contraseña se recibe como `password` y el servidor la guarda cifrada en `password_hash`. Nunca se devuelve al front. El `rol_id` se asigna al crear el usuario.

## 2. Negocios

Ruta base: `url/negocios`

### Tabla 4. Métodos CRUD de la entidad negocios

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| POST | `url/negocios` | Body: `nombre`, `numero_contacto`, `biografia`, `user_vendedor`, `ubicacion` (`nombre_direccion`, `provincia`, `ciudad`, `numero`, `num_dpto`, `piso`, `referencia`) y `horarios` (arreglo de objetos con `dia`, `horario_apertura`, `horario_clausura`). Archivo: `img_negocio` | 201. Negocio creado con datos propios, ubicación y horarios generados | Crea un negocio |
| GET | `url/negocios` | Nada | 200. Lista de negocios con su ubicación y horarios | Devuelve todos los negocios |
| PUT | `url/negocios/:id` | URL: `id`. Body: `nombre`, `numero_contacto`, `biografia`, `ubicacion`, `horarios`. Archivo: `imagen_url` | 200. Negocio actualizado. Error 404 si no existe | Modifica un negocio |
| DELETE | `url/negocios/:id` | URL: `id` | 200. Mensaje de confirmación mediante eliminación lógica | Elimina un negocio |

Los horarios se envían como un arreglo porque un negocio tiene un horario por cada día de la semana. El campo `dia` es un entero de un dígito.

## 3. Productos

Ruta base: `url/productos`

### Tabla 5. Métodos CRUD de la entidad productos

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| POST | `url/productos` | Body: `nombre`, `precio`, `descripcion`, `esta_disponible`, `categoria_id`, `negocio_id`. Archivo: `imagen_producto` | 201. Producto creado con `id`, `nombre`, `precio`, `puntuacion_media`, `esta_disponible`, `descripcion`, `categoria_id`, `negocio_id`, `imagen_url` y `created_at` | Crea un producto |
| GET | `url/productos` | Nada | 200. Lista de productos | Devuelve todos los productos |
| PUT | `url/productos/:id` | URL: `id`. Archivo: `imagen_producto`. Body: `nombre`, `precio`, `descripcion`, `esta_disponible`, `categoria_id` | 200. Producto actualizado. Error 404 si no existe | Modifica un producto |
| DELETE | `url/productos/:id` | URL: `id` | 200. Mensaje de confirmación mediante eliminación lógica | Elimina un producto |

El campo `puntuacion_media` lo calcula el servidor a partir de las reseñas, por lo que el front no lo envía.

## 4. Pedidos

Ruta base: `url/pedidos`

### Tabla 6. Métodos CRUD de la entidad pedidos

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| POST | `url/pedidos` | Body: `cliente_id`, `negocio_id`, `detalles` (arreglo de objetos con `producto_id` y `cantidad`) | 201. Pedido creado con `id`, `estado`, `cliente_id`, `negocio_id`, `created_at` y detalles generados con `producto_id`, `cantidad` y `precio_unitario` | Crea un pedido |
| GET | `url/pedidos` | Nada | 200. Lista de pedidos con sus detalles | Devuelve todos los pedidos |
| PUT | `url/pedidos/:id` | URL: `id`. Body: `estado` | 200. Pedido con el estado actualizado. Error 400 si el estado no es válido | Modifica un pedido |
| DELETE | `url/pedidos/:id` | URL: `id` | 200. Mensaje de confirmación. El pedido y sus detalles son eliminados | Borra un pedido |

## 5. Reseñas

Ruta base: `url/resenas`

### Tabla 7. Métodos CRUD de la entidad reseñas

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| POST | `url/resenas` | Body: `puntuacion` (1 a 5), `texto` (máximo 200 caracteres), `producto_id`, `cliente_id`. Archivo opcional: `imagen_resena` | 201. Reseña creada con `id`, `puntuacion`, `texto`, `img`, `fecha_publicacion`, `producto_id`, `cliente_id` y `created_at` | Crea una reseña |
| GET | `url/resenas` | Nada | 200. Lista de reseñas | Devuelve todas las reseñas |
| PUT | `url/resenas/:id` | URL: `id`. Body: `puntuacion`, `texto`, `img` | 200. Reseña actualizada y puntuación media recalculada | Modifica una reseña |
| DELETE | `url/resenas/:id` | URL: `id` | 200. Mensaje de confirmación mediante eliminación lógica y recálculo de la puntuación media | Borra una reseña |

El campo `fecha_publicacion` lo genera el servidor.

## 6. Comentarios

Ruta base: `url/comentarios`

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| POST | `url/comentarios` | Body: `comentario` (máximo 200 caracteres), `usuario_id`, `es_negocio`, `resena_id` | 201. Comentario creado con `id`, `comentario`, `fecha_publicacion`, `usuario_id`, `resena_id` y `created_at` | Crea un comentario |
| GET | `url/comentarios/:resena_id` | URL: `resena_id` | 200. Lista de comentarios de la reseña | Devuelve todos los comentarios |
| PUT | `url/comentarios/:id` | URL: `id`. Body: `comentario` | 200. Comentario actualizado | Modifica un comentario |
| DELETE | `url/comentarios/:id` | URL: `id` | 200. Mensaje de confirmación | Borra un comentario |

El campo `fecha_publicacion` lo genera el servidor.

## 7. Categorías

Ruta base: `url/categorias`

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| POST | `url/categorias` | Body: `nombre_cat` | 201. Categoría creada con `nombre_cat` e `id` | Crea una categoría |
| GET | `url/categorias` | Nada | 200. Lista de categorías | Devuelve todas las categorías |
| PUT | `url/categorias/:id` | URL: `id`. Body: `nombre_categoria` | 200. Categoría actualizada | Modifica una categoría |
| DELETE | `url/categorias/:id` | URL: `id` | 200. Mensaje de confirmación | Borra una categoría |

## 8. Ubicaciones de negocios

Ruta base: `url/ubicacionesNegocios`

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| POST | `url/ubicacionesNegocios` | Body: `nombre_direccion`, `provincia`, `ciudad`, `calle`, `numero`, `num_dpto`, `piso`, `referencia` | 201. Mensaje de ubicación creada e `id` | Crea una ubicación para un negocio |
| GET | `url/ubicacionesNegocios` | Nada | 200. Lista de ubicaciones de negocios | Devuelve todas las ubicaciones |
| PUT | `url/ubicacionesNegocios/:id` | URL: `id`. Body: `nombre_direccion`, `provincia`, `ciudad`, `calle`, `numero`, `num_dpto`, `piso`, `referencia` | 200. Ubicación actualizada | Modifica una ubicación |
| DELETE | `url/ubicacionesNegocios/:id` | URL: `id` | 200. Ubicación eliminada | Elimina una ubicación |

## 9. Ubicaciones de usuarios

Ruta base: `url/ubicacionesUsuarios`

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| POST | `url/ubicacionesUsuarios` | Body: `nombre_direccion`, `provincia`, `ciudad`, `calle`, `numero`, `num_dpto`, `piso`, `referencia` | 201. Mensaje de ubicación creada e `id` | Crea una ubicación para el usuario autenticado |
| GET | `url/ubicacionesUsuarios` | Nada | 200. Lista de ubicaciones del usuario autenticado | Devuelve las ubicaciones del usuario |
| PUT | `url/ubicacionesUsuarios/:id` | URL: `id`. Body: `nombre_direccion`, `provincia`, `ciudad`, `calle`, `numero`, `num_dpto`, `piso`, `referencia` | 200. Ubicación actualizada | Modifica una ubicación |
| DELETE | `url/ubicacionesUsuarios/:id` | URL: `id` | 200. Ubicación eliminada | Elimina una ubicación |

## 10. Tarjetas

Ruta base: `url/tarjetas`

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| GET | `url/tarjetas` | Nada | 200. Lista de tarjetas del usuario autenticado | Devuelve las tarjetas guardadas |
| POST | `url/tarjetas` | Body: `marca`, `alias`, `titular`, `digitos`, `mes_vencimiento`, `anio_vencimiento`, `predeterminada` | 201. Tarjeta creada | Guarda una tarjeta simulada |
| PUT | `url/tarjetas/:id` | URL: `id`. Body: `marca`, `alias`, `titular`, `digitos`, `mes_vencimiento`, `anio_vencimiento`, `predeterminada` | 200. Tarjeta actualizada | Modifica una tarjeta |
| DELETE | `url/tarjetas/:id` | URL: `id` | 200. Mensaje de confirmación | Elimina una tarjeta |

Las marcas válidas son `Visa` y `Mastercard`. Solo puede existir una tarjeta predeterminada por usuario.

## 11. Horarios

Ruta base: `url/horarios`

| Método | Ruta | Recibe del front | Devuelve | Descripción |
|---|---|---|---|---|
| PUT | `url/horarios/modificarHorario/:negocio_id` | URL: `negocio_id`. Body: los horarios a modificar | 200. Horarios actualizados | Modifica los horarios completos del negocio |
| PUT | `url/horarios/modificarDia/:negocio_id` | URL: `negocio_id`. Body: datos del día | 200. Día actualizado | Modifica el horario de un día específico |

# Características nuevas implementadas

## Descripción del proyecto

Aplicación web de **delivery y gestión de pedidos** especializada en la venta de productos comestibles. Conecta comercios con clientes mediante una plataforma que permite explorar catálogos, realizar compras, gestionar pedidos y compartir opiniones sobre los productos adquiridos.

El proyecto busca simplificar la experiencia de compra y ofrecer a los vendedores un modelo de negocio basado en suscripciones, eliminando las comisiones por cada venta.

## Objetivos

- Facilitar la compra de productos comestibles con entrega a domicilio.
- Proporcionar herramientas de gestión para comercios y vendedores.
- Implementar un sistema de reseñas, comentarios y valoraciones que fomente la transparencia.
- Ofrecer un modelo SaaS con suscripciones mensuales o anuales, en lugar de comisiones por venta.

## Funcionalidades principales

### Clientes

- Registro e inicio de sesión mediante correo electrónico.
- Búsqueda y filtrado de productos por categoría y precio.
- Gestión de direcciones de entrega y tarjetas guardadas.
- Realización de pedidos con pago simulado en efectivo o tarjeta.
- Seguimiento del estado de los pedidos.
- Historial de compras y cancelaciones.
- Publicación de reseñas, comentarios y valoraciones.

### Vendedores

- Gestión de comercios desde una misma cuenta.
- Administración de perfiles, horarios y catálogos de productos.
- Control de disponibilidad de productos.
- Gestión de pedidos mediante su aceptación o cancelación.
- Administración de empleados mediante solicitudes y desvinculación.
- Respuesta a reseñas de sus propios comercios.

### Administradores

- Gestión de categorías globales.
- Administración de usuarios.
- Moderación de reseñas y comentarios.

## Gestión de pedidos

El flujo de compra contempla las siguientes etapas:

1. El cliente selecciona los productos de un comercio.
2. Elige una dirección de entrega y un método de pago.
3. El pedido queda pendiente de confirmación.
4. El vendedor acepta o cancela la solicitud.
5. Si el pedido es aceptado, se procesa el pago con tarjeta o se establece el pago en efectivo contra entrega.
6. El cliente puede seguir las actualizaciones del pedido hasta su entrega.

## Sistema de reseñas

- Publicación de reseñas con texto y una imagen opcional.
- Comentarios de clientes y respuestas de los vendedores.
- Valoraciones positivas o negativas.
- Recálculo automático de la puntuación media de los productos.
- Moderación del contenido por parte del administrador.

## Gestión de imágenes

Las imágenes admitidas son `.jpg`, `.jpeg`, `.png` y `.webp`, con un límite máximo de 5 MB. Los archivos se almacenan en carpetas separadas dentro de `uploads` y se sirven públicamente desde `/uploads`.

Entidades con soporte de imágenes:

- Usuarios
- Negocios
- Productos
- Reseñas

## Paginación de pedidos

La ruta `GET /api/pedidos/paginar` permite consultar pedidos paginados mediante los parámetros:

- `pagina`: número de página, comienza en 1.
- `limit`: cantidad de registros por página.
- `negocio_id`: enviado en el cuerpo de la petición para filtrar los pedidos del negocio.

La respuesta incluye `pagina`, `limit`, `cantidadRegistros`, `totalPaginas` y el arreglo `data`.

## Seguridad y autenticación

- Contraseñas cifradas con bcrypt.
- Autenticación mediante JWT con una vigencia de 24 horas.
- Autorización por roles mediante el middleware `validarUsuario`.
- Acciones protegidas según el rol del usuario autenticado.
- Validaciones de permisos y datos obligatorios en las rutas sensibles.

## Modelo de negocio

La aplicación utiliza un modelo **B2B SaaS (Software as a Service)** dirigido a comercios de productos comestibles.

En lugar de cobrar una comisión por cada venta, ofrece suscripciones mensuales o anuales con una tarifa fija. Esto permite a los comercios conservar sus ganancias sin depender del volumen de pedidos.

El sistema contempla renovaciones automáticas y un período de gracia de cinco días ante la falta de pago, tras el cual se desactivan los beneficios de la suscripción.

## Roles de usuario

| Rol | Responsabilidad principal |
|---|---|
| Administrador | Supervisar usuarios, categorías y contenido |
| Vendedor | Administrar comercios, productos y solicitudes de empleados |
| Empleado | Gestionar pedidos y solicitudes del negocio |
| Cliente | Comprar productos, gestionar pedidos y publicar opiniones |

## Estado del proyecto

Proyecto de desarrollo de una plataforma web de delivery con gestión de comercios, pedidos, suscripciones e interacción entre usuarios.
