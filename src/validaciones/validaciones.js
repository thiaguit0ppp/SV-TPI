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

const verificarProductoDisponible = async (producto_id) => {

    const sql = `
        SELECT id, negocio_id, imagen_url
        FROM productos
        WHERE id = ? AND esta_disponible = 1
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

async function verificarNegocioDeVendedor(idNegocio, vendedorId) {
    const [negocios] = await db.query(
        `SELECT id FROM negocios
         WHERE id = ? AND user_vendedor = ? AND eliminado = 0`,
        [idNegocio, vendedorId]
    );

    if (negocios.length === 0) {
        return {
            ok: false,
            status: 404,
            error: "No se encontró el negocio o no tienes permisos sobre él"
        };
    }

    return { ok: true, negocio: negocios[0] };
}

async function verificarUsuarioActivoPorEmail(email, rol) {
    let sql = `SELECT id FROM usuarios WHERE email = ? AND eliminado = 0`
    
    let parametros = [String(email).trim().toLowerCase()]
    if(rol){
        sql += ` AND rol_id = ?`
        parametros.push(rol)
    }
        
    const [usuarios] = await db.query(sql, parametros);

    if (usuarios.length === 0) {
        return {
            ok: false,
            status: 404,
            error: "No se encontró un usuario con ese email y rol"
        };
    }

    return { ok: true, usuario: usuarios[0] };
}

async function verificarVinculacionExistente(usuarioId, negocioId) {
    const [vinculaciones] = await db.query(
        `SELECT id, estado FROM empleados_negocios
         WHERE usuario_id = ? AND negocio_id = ?`,
        [usuarioId, negocioId]
    );

    if (vinculaciones.length > 0) {
        return {
            ok: false,
            status: 409,
            error: "Ya existe una solicitud o vinculación con este negocio",
            estado: vinculaciones[0].estado
        };
    }

    return { ok: true };
}

async function verificarSolicitudPendiente(usuarioId, negocioId) {
    const [solicitudes] = await db.query(
        `SELECT id
         FROM empleados_negocios
         WHERE usuario_id = ?
           AND negocio_id = ?
           AND estado = 'pendiente'`,
        [usuarioId, negocioId]
    );

    if (solicitudes.length === 0) {
        return {
            ok: false,
            status: 404,
            error: "No existe una solicitud pendiente para este negocio"
        };
    }

    return { ok: true, solicitud: solicitudes[0] };
}

async function verificarVinculacionAceptada(usuarioId, negocioId) {
    const [vinculaciones] = await db.query(
        `SELECT id FROM empleados_negocios
         WHERE usuario_id = ?
           AND negocio_id = ?
           AND estado = 'aceptada'`,
        [usuarioId, negocioId]
    );

    if (vinculaciones.length === 0) {
        return {
            ok: false,
            status: 404,
            error: "El empleado no está vinculado a este negocio"
        };
    }

    return { ok: true, vinculacion: vinculaciones[0] };
}

module.exports = {
    verificarCategoria,
    verificarProducto,
    verificarProductoDisponible,
    verificarPermisoNegocio,
    verificarNegocioDeVendedor,
    verificarUsuarioActivoPorEmail,
    verificarVinculacionExistente,
    verificarSolicitudPendiente,
    verificarVinculacionAceptada
};
