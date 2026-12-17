const db = require("../config/db");

async function obtenerDetalles(id_pedido) {
    try {
        const sql = `
            SELECT dp.*, p.nombre AS producto_nombre, p.imagen_url AS producto_imagen
            FROM detalle_pedidos dp
            LEFT JOIN productos p ON dp.producto_id = p.id
            WHERE dp.pedido_id = ?
        `;
        const [rows] = await db.query(sql, [id_pedido]);
        return rows;
    } catch (error) {
        throw new Error(`Error al obtener los detalles del pedido: ${error.message}`);
    }
}

async function crearDetalles(pedidoId, detalles) {
    try {
        if (!pedidoId) {
            throw new Error("El parámetro pedidoId es obligatorio.");
        }
        if (!Array.isArray(detalles) || detalles.length === 0) {
            throw new Error("El parámetro detalles debe ser un array de objetos válido.");
        }

        const values = await Promise.all(
            detalles.map((det) =>
                db.query(
                    "SELECT precio FROM productos WHERE id = ? AND eliminado = 0 LIMIT 1",
                    [det.producto_id]
                ).then(([productos]) => {
                    if (productos.length === 0) {
                        throw new Error(`El producto con ID ${det.producto_id} no existe o está eliminado.`);
                    }

                    return [
                        det.cantidad,
                        productos[0].precio,
                        det.producto_id,
                        pedidoId
                    ];
                })
            )
        );

        const sql = "INSERT INTO detalle_pedidos (cantidad, precio_unitario, producto_id, pedido_id) VALUES ?";//Bulk insert
        const [result] = await db.query(sql, [values]);

        return {
            message: "Detalles creados con éxito",
            registrosInsertados: result.affectedRows,
            primerIdGenerado: result.insertId
        };
    } catch (error) {
        throw new Error(`Error al crear los detalles del pedido: ${error.message}`);
    }
}

module.exports = {
    crearDetalles,
    obtenerDetalles
}