const db = require("../config/db");

const verificarCategoria = async (categoria_id) => {

    const sql = `
        SELECT id
        FROM categorias
        WHERE id = ?
    `;

    const [categorias] = await db.query(sql, [categoria_id]);

    return categorias.length > 0;
};

const verificarProducto = async (producto_id) => {

    const sql = `
        SELECT id, negocio_id, imagen_url
        FROM productos
        WHERE id = ? AND eliminado = 0
    `;

    const [productos] = await db.query(sql, [producto_id]);

    return productos.length > 0 ? productos[0] : null;
};

const verificarPermisoNegocio = async (usuario, negocio_id) => {

    const { id: usuario_id, rol_id } = usuario;

    // Verificar existencia del negocio
    const sqlNegocio = `
        SELECT id, user_vendedor
        FROM negocios
        WHERE id = ? AND eliminado = 0
    `;

    const [negocios] = await db.query(sqlNegocio, [negocio_id]);

    if (negocios.length === 0) {
        return {
            valido: false,
            error: "El negocio no existe",
            status: 404
        };
    }

    // Administrador
    if (Number(rol_id) === 1) {
        return { valido: true };
    }

    // Vendedor
    if (Number(rol_id) === 2) {

        if (Number(negocios[0].user_vendedor) !== Number(usuario_id)) {
            return {
                valido: false,
                error: "No tienes permisos sobre este negocio",
                status: 403
            };
        }

        return { valido: true };
    }

    // Empleado
    if (Number(rol_id) === 3) {

        const sqlEmpleado = `
            SELECT id
            FROM empleados_negocios
            WHERE usuario_id = ?
              AND negocio_id = ?
              AND estado = 'aceptada'
        `;

        const [relaciones] = await db.query(sqlEmpleado, [
            usuario_id,
            negocio_id
        ]);

        if (relaciones.length === 0) {
            return {
                valido: false,
                error: "No tienes permisos sobre este negocio",
                status: 403
            };
        }

        return { valido: true };
    }

    return {
        valido: false,
        error: "No tienes permisos para realizar esta operación",
        status: 403
    };
};


module.exports = {
    verificarCategoria,
    verificarProducto,
    verificarPermisoNegocio
};
