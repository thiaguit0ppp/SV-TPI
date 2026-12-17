const router = require("express").Router();
const db = require("../config/db");
const fileUpload = require("express-fileupload");

const { validarUsuario } = require("../middlewares/auth");

const { verificarCategoria, verificarProducto, verificarPermisoNegocio } = require("./../validaciones/validaciones");

const { guardarArchivo, reemplazarArchivo } = require("../gestionarImagenes/gestion");

// Configuración de subida de imágenes
router.use(fileUpload({
    limits: { fileSize: 5 * 1024 * 1024 },
    abortOnLimit: true,
    responseOnLimit: "El archivo es demasiado grande. El tamaño máximo permitido es de 5MB."
}));

router.get("/", async (req, res) => {
    try {

        const limite = req.query.limit !== undefined && req.query.limit !== ""
            ? Number(req.query.limit)
            : null;

        const busqueda = req.query.busqueda?.trim() || "";
        const categoria_id = req.query.categoria_id !== undefined && req.query.categoria_id !== ""
            ? Number(req.query.categoria_id)
            : null;

        const precioMin = req.query.precioMin !== undefined && req.query.precioMin !== ""
            ? Number(req.query.precioMin)
            : null;
        const precioMax = req.query.precioMax !== undefined && req.query.precioMax !== ""
            ? Number(req.query.precioMax)
            : null;

        const ordenarPor = (req.query.ordenarPor || "nombre").toLowerCase();
        const orden = (req.query.orden || "ASC").toUpperCase();

        // Validar límite si se envía
        if (limite !== null && (!Number.isInteger(limite) || limite <= 0)) {
            return res.status(400).json({
                error: "El parámetro limit debe ser un entero mayor a cero"
            });
        }

        // Validar categoría si se envía
        if (categoria_id !== null && (!Number.isInteger(categoria_id) || categoria_id <= 0)) {
            return res.status(400).json({
                error: "El parámetro categoria_id debe ser un entero mayor a cero"
            });
        }

        // Validar rango de precios si se envía
        if (precioMin !== null && (Number.isNaN(precioMin) || precioMin < 0)) {
            return res.status(400).json({
                error: "El parámetro precioMin debe ser un número mayor o igual a cero"
            });
        }

        if (precioMax !== null && (Number.isNaN(precioMax) || precioMax < 0)) {
            return res.status(400).json({
                error: "El parámetro precioMax debe ser un número mayor o igual a cero"
            });
        }

        if (precioMin !== null && precioMax !== null && precioMin > precioMax) {
            return res.status(400).json({
                error: "El parámetro precioMin no puede ser mayor que precioMax"
            });
        }

        // Validar dirección de ordenamiento
        if (!["ASC", "DESC"].includes(orden)) {
            return res.status(400).json({
                error: "La dirección debe ser ASC o DESC"
            });
        }

        // Validar columna de ordenamiento (mapeo seguro para evitar SQL injection)
        const columnasPermitidas = [
            "precio",
            "nombre",
            "puntuacion_media",
            "created_at"
        ];

        if (!columnasPermitidas.includes(ordenarPor)) {
            return res.status(400).json({
                error: "Columna de ordenamiento no permitida"
            });
        }

        const columnaOrdenSQL = `p.${ordenarPor}`;

        // Construcción dinámica de filtros
        const condiciones = [
            "p.eliminado = 0",
            "n.eliminado = 0"
        ];
        const parametros = [];

        // Búsqueda por nombre o descripción del producto, o nombre del negocio
        if (busqueda) {
            condiciones.push(`
                (
                    p.nombre LIKE ?
                    OR p.descripcion LIKE ?
                    OR n.nombre LIKE ?
                )
            `);
            parametros.push(
                `%${busqueda}%`,
                `%${busqueda}%`,
                `%${busqueda}%`
            );
        }

        // Filtro por categoría
        if (categoria_id !== null) {
            condiciones.push("p.categoria_id = ?");
            parametros.push(categoria_id);
        }

        // Filtro por rango de precio
        if (precioMin !== null) {
            condiciones.push("p.precio >= ?");
            parametros.push(precioMin);
        }

        if (precioMax !== null) {
            condiciones.push("p.precio <= ?");
            parametros.push(precioMax);
        }

        const where = `WHERE ${condiciones.join(" AND ")}`;

        let sql = `
            SELECT
                p.id,
                p.nombre,
                p.precio,
                p.puntuacion_media,
                p.esta_disponible,
                p.descripcion,
                p.categoria_id,
                p.negocio_id,
                n.nombre AS negocio_nombre,
                p.imagen_url,
                p.eliminado,
                p.created_at
            FROM productos p
            INNER JOIN negocios n ON p.negocio_id = n.id
            ${where}
            ORDER BY ${columnaOrdenSQL} ${orden}, p.id ASC
        `;

        if (limite !== null) {
            sql += " LIMIT ?";
            parametros.push(limite);
        }

        const [productos] = await db.query(sql, parametros);

        return res.status(200).json(productos);
    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const productoIdNum = Number(id);
        if (!id || Number.isNaN(productoIdNum)) {
            return res.status(400).json({
                error: "Se requiere un id de producto válido"
            });
        }

        const [productos] = await db.query(
            `SELECT *
             FROM productos
             WHERE id = ? AND eliminado = 0`,
            [productoIdNum]
        );

        if (productos.length === 0) {
            return res.status(404).json({
                error: "No se encontró el producto"
            });
        }

        return res.status(200).json(productos[0]);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.post("/", validarUsuario([2, 3]), async (req, res) => {
    try {
        const { nombre, precio, puntuacion_media, esta_disponible, descripcion, categoria_id, negocio_id } = req.body;

        // Recibir imagen
        const img = req.files?.imagen;

        // Validar nombre
        if (!nombre || typeof nombre !== "string" || !nombre.trim()) {
            return res.status(400).json({
                error: "El nombre del producto es obligatorio"
            });
        }

        // Validar precio
        if (
            precio === undefined ||
            precio === null ||
            precio === "" ||
            !Number.isFinite(Number(precio)) ||
            Number(precio) < 0
        ) {
            return res.status(400).json({
                error: "El precio debe ser un número mayor o igual a cero"
            });
        }

        // Validar puntuación
        if (
            puntuacion_media !== undefined &&
            puntuacion_media !== null &&
            (
                !Number.isFinite(Number(puntuacion_media)) ||
                Number(puntuacion_media) < 0 ||
                Number(puntuacion_media) > 5
            )
        ) {
            return res.status(400).json({
                error: "La puntuación debe estar entre 0 y 5"
            });
        }

        // Validar disponibilidad
        if (
            esta_disponible !== undefined &&
            esta_disponible !== null &&
            !["0", "1"].includes(esta_disponible)
        ) {
            return res.status(400).json({
                error: 'El campo esta_disponible debe ser "0", "1" o null'
            });
        }

        // Validar IDs
        if (!(Number(categoria_id) > 0)) {
            return res.status(400).json({
                error: "El ID de la categoría es obligatorio y debe ser mayor a cero"
            });
        }

        if (!(Number(negocio_id) > 0)) {
            return res.status(400).json({
                error: "El ID del negocio es obligatorio y debe ser mayor a cero"
            });
        }

        // Verificar que la categoría exista
        const categoriaExiste = await verificarCategoria(categoria_id);

        if (!categoriaExiste) {
            return res.status(404).json({
                error: "La categoría no existe"
            });
        }

        // Verificar permisos sobre el negocio
        const permiso = await verificarPermisoNegocio(
            req.user,
            negocio_id
        );

        if (!permiso.valido) {
            return res.status(permiso.status).json({
                error: permiso.error
            });
        }

        // Crear producto
        const sql = `
            INSERT INTO productos
                (nombre, precio, puntuacion_media, esta_disponible,
                 descripcion, categoria_id, negocio_id)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `;

        const parametros = [
            nombre.trim(),
            precio,
            puntuacion_media ?? 0,
            esta_disponible ?? null,
            descripcion || null,
            categoria_id,
            negocio_id
        ];

        const [result] = await db.query(sql, parametros);

        const productoId = result.insertId;

        // Guardar imagen si se recibió una
        if (img) {
            const nombreArchivo = await guardarArchivo(img, productoId, "productos");
            const imagen_url = `/uploads/productos/${nombreArchivo}`;

            await db.query(
                "UPDATE productos SET imagen_url = ? WHERE id = ?",
                [imagen_url, productoId]
            );
        }

        return res.status(201).json({
            message: "Producto creado con éxito",
            id: productoId
        });

    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.put("/:id", validarUsuario([1, 2, 3]), async (req, res) => {
    try {
        const { id } = req.params;

        const { nombre, precio, puntuacion_media, esta_disponible, descripcion, categoria_id, negocio_id } = req.body;

        // Recibir imagen
        const img = req.files?.imagen;

        // Validar ID del producto
        if (!(Number(id) > 0)) {
            return res.status(400).json({
                error: "El ID del producto es obligatorio y debe ser mayor a cero"
            });
        }

        // Validar nombre
        if (!nombre || typeof nombre !== "string" || !nombre.trim()) {
            return res.status(400).json({
                error: "El nombre del producto es obligatorio"
            });
        }

        // Validar precio
        if (
            precio === undefined ||
            precio === null ||
            precio === "" ||
            !Number.isFinite(Number(precio)) ||
            Number(precio) < 0
        ) {
            return res.status(400).json({
                error: "El precio debe ser un número mayor o igual a cero"
            });
        }

        // Validar puntuación
        if (
            puntuacion_media !== undefined &&
            puntuacion_media !== null &&
            (
                !Number.isFinite(Number(puntuacion_media)) ||
                Number(puntuacion_media) < 0 ||
                Number(puntuacion_media) > 5
            )
        ) {
            return res.status(400).json({
                error: "La puntuación debe estar entre 0 y 5"
            });
        }

        // Validar disponibilidad
        if (
            esta_disponible !== undefined &&
            esta_disponible !== null &&
            ![0, 1, true, false, "0", "1", "true", "false"].includes(esta_disponible)
        ) {
            return res.status(400).json({
                error: "El campo esta_disponible debe ser booleano"
            });
        }

        // Validar IDs
        if (!(Number(categoria_id) > 0)) {
            return res.status(400).json({
                error: "El ID de la categoría es obligatorio y debe ser mayor a cero"
            });
        }

        if (!(Number(negocio_id) > 0)) {
            return res.status(400).json({
                error: "El ID del negocio es obligatorio y debe ser mayor a cero"
            });
        }

        // Verificar que el producto exista
        const producto = await verificarProducto(id);

        if (!producto) {
            return res.status(404).json({
                error: "El producto no existe"
            });
        }

        // Comprobar que el negocio corresponda al producto
        if (Number(producto.negocio_id) !== Number(negocio_id)) {
            return res.status(403).json({
                error: "El producto no pertenece al negocio indicado"
            });
        }

        // Verificar permisos sobre el negocio
        const permiso = await verificarPermisoNegocio(
            req.user,
            producto.negocio_id
        );

        if (!permiso.valido) {
            return res.status(permiso.status).json({
                error: permiso.error
            });
        }

        // Verificar que la categoría exista
        const categoriaExiste = await verificarCategoria(categoria_id);

        if (!categoriaExiste) {
            return res.status(404).json({
                error: "La categoría no existe"
            });
        }

        // Reemplazar imagen si se recibió una nueva
        let imagen_url = null;

        if (img) {
            const nombreArchivo = await reemplazarArchivo(img, producto.imagen_url, id, "productos");
            imagen_url = `/uploads/productos/${nombreArchivo}`;
        }

        // Actualizar producto
        let sql;
        let parametros;

        if (img) {
            sql = `
                UPDATE productos
                SET nombre = ?,
                    precio = ?,
                    puntuacion_media = ?,
                    esta_disponible = ?,
                    descripcion = ?,
                    categoria_id = ?,
                    imagen_url = ?
                WHERE id = ?
                  AND negocio_id = ?
                  AND eliminado = 0
            `;

            parametros = [
                nombre.trim(),
                precio,
                puntuacion_media ?? 0,
                esta_disponible ?? 1,
                descripcion || null,
                categoria_id,
                imagen_url,
                id,
                producto.negocio_id
            ];

        } else {
            sql = `
                UPDATE productos
                SET nombre = ?,
                    precio = ?,
                    puntuacion_media = ?,
                    esta_disponible = ?,
                    descripcion = ?,
                    categoria_id = ?
                WHERE id = ?
                  AND negocio_id = ?
                  AND eliminado = 0
            `;

            parametros = [
                nombre.trim(),
                precio,
                puntuacion_media ?? 0,
                esta_disponible ?? null,
                descripcion || null,
                categoria_id,
                id,
                producto.negocio_id
            ];
        }

        const [result] = await db.query(sql, parametros);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                error: "No se pudo actualizar el producto"
            });
        }

        return res.status(200).json({
            message: "Producto actualizado con éxito"
        });

    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.delete("/:id", validarUsuario([1, 2, 3]), async (req, res) => {
    try {
        const { id } = req.params;

        // Validar ID del producto
        if (!(Number(id) > 0)) {
            return res.status(400).json({
                error: "El ID del producto es obligatorio y debe ser mayor a cero"
            });
        }

        // Verificar que el producto exista
        const producto = await verificarProducto(id);

        if (!producto) {
            return res.status(404).json({
                error: "El producto no existe"
            });
        }

        // Verificar que el usuario tenga permisos sobre el negocio
        const permiso = await verificarPermisoNegocio(
            req.user,
            producto.negocio_id
        );

        if (!permiso.valido) {
            return res.status(permiso.status).json({
                error: permiso.error
            });
        }

        // Eliminar producto lógicamente
        const sql = `
            UPDATE productos
            SET eliminado = 1
            WHERE id = ?
              AND negocio_id = ?
              AND eliminado = 0
        `;

        const [result] = await db.query(sql, [
            id,
            producto.negocio_id
        ]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                error: "No se pudo eliminar el producto"
            });
        }

        return res.status(200).json({
            message: "Producto eliminado con éxito"
        });

    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

module.exports = router;