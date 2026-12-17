const router = require("express").Router();
const db = require("../config/db");

const { validarUsuario } = require("../middlewares/auth");
const { crearDetalles, obtenerDetalles } = require("./detalles_pedidos");
const { negocioEstaAbierto } = require("./negocioAbierto");
const { verificarProducto, verificarProductoDisponible } = require("../validaciones/validaciones");


// Obtener todos los pedidos activos de un negocio (roles 1, 2 y 3)
router.get("/", validarUsuario([1, 2, 3]), async (req, res) => {
    try {
        const negocio_id = req.query.negocio_id || req.body?.negocio_id;

        if (!negocio_id || Number(negocio_id) <= 0) {
            return res.status(400).json({
                error: "El campo negocio_id es obligatorio y debe ser mayor a cero"
            });
        }

        const sql = `
            SELECT p.*, u.nombre AS cliente_nombre, u.apellido AS cliente_apellido
            FROM pedidos p
            LEFT JOIN usuarios u ON p.cliente_id = u.id
            WHERE p.eliminado = 0 AND p.negocio_id = ?
        `;
        const [rows] = await db.query(sql, [negocio_id]);

        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

// Obtener pedidos paginados de un negocio con sus detalles (roles 1, 2 y 3)
router.get("/paginar", validarUsuario([1, 2, 3]), async (req, res) => {
    try {
        const negocio_id = req.query.negocio_id || req.body?.negocio_id;

        if (!negocio_id || Number(negocio_id) <= 0) {
            return res.status(400).json({
                error: "El campo negocio_id es obligatorio y debe ser mayor a cero"
            });
        }

        const pagina = Number(req.query.pagina) || 1;
        const limit = Number(req.query.limit) || 10;

        if (pagina <= 0 || limit <= 0) {
            return res.status(400).json({
                error: "Los parámetros pagina y limit deben ser mayores a cero"
            });
        }

        const offset = (pagina - 1) * limit;

        const sqlCantidad = "SELECT COUNT(*) AS total FROM pedidos WHERE eliminado = 0 AND negocio_id = ?";
        const [consultaCantidad] = await db.query(sqlCantidad, [negocio_id]);
        const cantidadRegistros = Number(consultaCantidad[0].total);
        const totalPaginas = Math.ceil(cantidadRegistros / limit);

        const sql = `
            SELECT p.*, u.nombre AS cliente_nombre, u.apellido AS cliente_apellido
            FROM pedidos p
            LEFT JOIN usuarios u ON p.cliente_id = u.id
            WHERE p.eliminado = 0 AND p.negocio_id = ?
            ORDER BY p.id ASC LIMIT ? OFFSET ?
        `;
        const [pedidos] = await db.query(sql, [negocio_id, limit, offset]);

        const pedidosDetallados = await Promise.all(
            pedidos.map(async (p) => {
                const detalles = await obtenerDetalles(p.id);
                p.detalles = detalles;
                return p;
            })
        );

        return res.status(200).json({
            pagina,
            limit,
            cantidadRegistros,
            totalPaginas,
            data: pedidosDetallados,
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

// Obtener los pedidos del cliente autenticado (solo sus propios pedidos, rol 4)
router.get("/mis-pedidos", validarUsuario([4]), async (req, res) => {
    try {
        const clienteId = req.user.id;
        const sql = `
            SELECT p.*, n.nombre AS negocio_nombre, n.imagen_url AS negocio_imagen
            FROM pedidos p
            LEFT JOIN negocios n ON p.negocio_id = n.id
            WHERE p.eliminado = 0 AND p.cliente_id = ?
            ORDER BY p.id DESC
        `;
        const [pedidos] = await db.query(sql, [clienteId]);

        const pedidosDetallados = await Promise.all(
            pedidos.map(async (p) => {
                p.detalles = await obtenerDetalles(p.id);
                return p;
            })
        );

        return res.status(200).json(pedidosDetallados);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

// Obtener historial de pedidos paginado y filtrado de un negocio (roles 1, 2 y 3)
router.get("/historial", validarUsuario([1, 2, 3]), async (req, res) => {
    try {
        const negocio_id = req.query.negocio_id || req.body?.negocio_id;

        if (!negocio_id || Number(negocio_id) <= 0) {
            return res.status(400).json({
                error: "El campo negocio_id es obligatorio y debe ser mayor a cero"
            });
        }

        const pagina = Number(req.query.pagina) || 1;
        const limit = Number(req.query.limit) || 10;

        if (pagina <= 0 || limit <= 0) {
            return res.status(400).json({
                error: "Los parámetros pagina y limit deben ser mayores a cero"
            });
        }

        const offset = (pagina - 1) * limit;
        const busqueda = (req.query.busqueda || "").trim();
        const estado = (req.query.estado || "todos").trim();
        const totalMin = req.query.totalMin !== undefined && req.query.totalMin !== "" ? Number(req.query.totalMin) : null;
        const totalMax = req.query.totalMax !== undefined && req.query.totalMax !== "" ? Number(req.query.totalMax) : null;
        const horaDesde = (req.query.horaDesde || "").trim();
        const horaHasta = (req.query.horaHasta || "").trim();
        const ordenarPor = req.query.ordenarPor || "id";
        const orden = req.query.orden === "ASC" ? "ASC" : "DESC";

        const columnasOrden = {
            id: "p.id",
            cliente: "u.nombre",
            total: "total_calculado",
            estado: "p.estado",
        };
        const columnaOrdenSQL = columnasOrden[ordenarPor] || "p.id";

        const condiciones = ["p.negocio_id = ?"];
        const params = [negocio_id];

        if (busqueda) {
            const like = `%${busqueda}%`;
            condiciones.push("(p.id LIKE ? OR u.nombre LIKE ? OR u.apellido LIKE ?)");
            params.push(like, like, like);
        }

        if (estado && estado !== "todos") {
            if (estado.toLowerCase() === "rechazado") {
                condiciones.push("(p.eliminado = 1 OR p.estado = 'rechazado')");
            } else {
                condiciones.push("p.eliminado = 0 AND p.estado = ?");
                params.push(estado);
            }
        }

        if (horaDesde) {
            condiciones.push("TIME(p.created_at) >= ?");
            params.push(horaDesde);
        }

        if (horaHasta) {
            condiciones.push("TIME(p.created_at) <= ?");
            params.push(horaHasta);
        }

        const havingCondiciones = [];
        const havingParams = [];
        if (totalMin !== null && !Number.isNaN(totalMin)) {
            havingCondiciones.push("total_calculado >= ?");
            havingParams.push(totalMin);
        }
        if (totalMax !== null && !Number.isNaN(totalMax)) {
            havingCondiciones.push("total_calculado <= ?");
            havingParams.push(totalMax);
        }

        const whereSQL = condiciones.join(" AND ");
        const havingSQL = havingCondiciones.length > 0 ? `HAVING ${havingCondiciones.join(" AND ")}` : "";

        const sqlBase = `
            SELECT
                p.*,
                u.nombre AS cliente_nombre,
                u.apellido AS cliente_apellido,
                COALESCE(SUM(dp.cantidad * dp.precio_unitario), 0) AS total_calculado
            FROM pedidos p
            LEFT JOIN usuarios u ON p.cliente_id = u.id
            LEFT JOIN detalle_pedidos dp ON dp.pedido_id = p.id
            WHERE ${whereSQL}
            GROUP BY p.id
            ${havingSQL}
        `;

        const sqlCantidad = `SELECT COUNT(*) AS total FROM (${sqlBase}) AS sub`;
        const [consultaCantidad] = await db.query(sqlCantidad, [...params, ...havingParams]);
        const cantidadRegistros = Number(consultaCantidad[0]?.total || 0);
        const totalPaginas = Math.max(1, Math.ceil(cantidadRegistros / limit));

        const sqlPaginado = `
            ${sqlBase}
            ORDER BY ${columnaOrdenSQL} ${orden}
            LIMIT ? OFFSET ?
        `;
        const [pedidos] = await db.query(sqlPaginado, [...params, ...havingParams, limit, offset]);

        const pedidosDetallados = await Promise.all(
            pedidos.map(async (p) => {
                p.detalles = await obtenerDetalles(p.id);
                return p;
            })
        );

        return res.status(200).json({
            pagina,
            limit,
            offset,
            cantidadRegistros,
            totalPaginas,
            data: pedidosDetallados,
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

// Obtener un pedido específico por ID junto con sus detalles y estado de envío simulado
router.get("/:id", validarUsuario([1, 2, 3, 4]), async (req, res) => {
    try {
        const { id } = req.params;

        if (!id || Number(id) <= 0) {
            return res.status(400).json({
                error: "El ID del pedido es obligatorio y debe ser mayor a cero"
            });
        }

        const sql = "SELECT * FROM pedidos WHERE id = ?";
        const [rows] = await db.query(sql, [id]);

        if (rows.length === 0) {
            return res.status(404).json({ error: "Pedido no encontrado" });
        }

        const pedido = rows[0];
        if (req.user.rol === 4 && Number(pedido.cliente_id) !== Number(req.user.id)) {
            return res.status(403).json({ error: "No tienes permiso para ver este pedido" });
        }

        pedido.detalles = await obtenerDetalles(pedido.id);
        return res.status(200).json(pedido);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

// Crear un nuevo pedido para un negocio abierto (solo clientes, rol 4)
router.post("/", validarUsuario([4]), async (req, res) => {
    try {
        const cliente_id = req.user.id;
        const { negocio_id, productos } = req.body;

        if (!negocio_id || Number(negocio_id) <= 0) {
            return res.status(400).json({
                error: "El campo negocio_id es obligatorio y debe ser mayor a cero"
            });
        }

        const horario = await negocioEstaAbierto(negocio_id);
        if (!horario.abierto) {
            return res.status(400).json({
                error: horario.mensaje
            });
        }

        if (!Array.isArray(productos) || productos.length === 0) {
            return res.status(400).json({
                error: "Debe enviar al menos un producto en el pedido"
            });
        }

        const productosMal = productos.filter(
            (item) =>
                !item ||
                !item.producto_id ||
                Number(item.producto_id) <= 0 ||
                !item.cantidad ||
                Number(item.cantidad) <= 0
        );

        if (productosMal.length > 0) {
            return res.status(400).json({
                error: "Cada producto debe tener producto_id y cantidad mayores a cero"
            });
        }

        //Consultar cada producto con su función
        const productosDB = await Promise.all(
            productos.map((item) => verificarProducto(item.producto_id))
        );
        

        //Comprobar que todos existan
        const productosNoExisten = productosDB.filter((producto) => !producto);

        if (productosNoExisten.length > 0) {
            return res.status(404).json({
                error: "Uno o más productos no existen"
            });
        }

        //Comprobar que todos estén disponibles
        const disponibilidadDB = await Promise.all(
            productos.map((item) => verificarProductoDisponible(item.producto_id))
        );
        const productosNoDisponibles = disponibilidadDB.filter((disponible) => !disponible);

        if (productosNoDisponibles.length > 0) {
            return res.status(400).json({
                error: "Uno o más productos no están disponibles"
            });
        }

        //Comprobar que el negocio corresponda a cada producto
        const productosOtroNegocio = productosDB.filter(
            (producto) => Number(producto.negocio_id) !== Number(negocio_id)
        );

        if (productosOtroNegocio.length > 0) {
            return res.status(403).json({
                error: "Uno o más productos no pertenecen al negocio indicado"
            });
        }

        // Por defecto la base de datos usará el estado 'entrante'
        const sql = "INSERT INTO pedidos (cliente_id, negocio_id) VALUES (?, ?)";
        const [rows] = await db.query(sql, [cliente_id, negocio_id]);
        const pedidoId = rows.insertId;

        const resultadoDetalles = await crearDetalles(pedidoId, productos);

        return res.status(201).json({
            message: "Pedido creado con éxito",
            id: pedidoId,
            detalles: resultadoDetalles
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

// Actualizar el estado de un pedido e iniciar la simulación de envío si se marca como completado (roles 2 y 3)
router.put("/:id", validarUsuario([2, 3]), async (req, res) => {
    try {
        const { id } = req.params;
        const { estado } = req.body;

        if (!id || Number(id) <= 0) {
            return res.status(400).json({
                error: "El ID del pedido es obligatorio y debe ser mayor a cero"
            });
        }

        if (!estado) {
            return res.status(400).json({
                error: "El campo estado es obligatorio"
            });
        }

        const sql = "UPDATE pedidos SET estado = ? WHERE id = ? AND eliminado = 0";
        const [result] = await db.query(sql, [estado, id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                error: "Pedido no encontrado"
            });
        }

        return res.status(200).json({ message: "Estado del pedido actualizado con éxito" });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

// Eliminar (baja lógica) o rechazar un pedido (roles 1, 2 y 3)
router.delete("/:id", validarUsuario([1, 2, 3]), async (req, res) => {
    try {
        const { id } = req.params;

        if (!id || Number(id) <= 0) {
            return res.status(400).json({
                error: "El ID del pedido es obligatorio y debe ser mayor a cero"
            });
        }

        const sql = "UPDATE pedidos SET eliminado = 1 WHERE id = ? AND eliminado = 0";
        const [result] = await db.query(sql, [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                error: "Pedido no encontrado"
            });
        }

        return res.status(200).json({ message: "Pedido eliminado con éxito" });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

module.exports = router;