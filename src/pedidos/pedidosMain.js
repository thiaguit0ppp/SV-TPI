const router = require("express").Router();
const db = require("../config/db");

const { validarUsuario } = require("../middlewares/auth");
const { crearDetalles, obtenerDetalles } = require("./detalles_pedidos");
const { negocioEstaAbierto } = require("./negocioAbierto");
const { verificarProducto } = require("../validaciones/validaciones");

router.get("/", validarUsuario([1, 2, 3]), async (req, res) => {
    try {
        const { negocio_id } = req.body;

        if (!negocio_id || Number(negocio_id) <= 0) {
            return res.status(400).json({
                error: "El campo negocio_id es obligatorio y debe ser mayor a cero"
            });
        }

        const sql = "SELECT * FROM pedidos WHERE eliminado = 0 AND negocio_id = ?";
        const [rows] = await db.query(sql, [negocio_id]);

        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.get("/paginar", validarUsuario([1, 2, 3]), async (req, res) => {
    try {
        const { negocio_id } = req.body;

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

        const sql = "SELECT * FROM pedidos WHERE eliminado = 0 AND negocio_id = ? ORDER BY id ASC LIMIT ? OFFSET ?";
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