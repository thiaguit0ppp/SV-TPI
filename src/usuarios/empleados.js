const router = require("express").Router();
const db = require("../config/db");

const { validarUsuario } = require("../middlewares/auth");
const {
    verificarNegocioDeVendedor,
    verificarUsuarioActivoPorEmail,
    verificarVinculacionExistente,
    verificarSolicitudPendiente,
    verificarVinculacionAceptada
} = require("../validaciones/validaciones");

router.get("/solicitudes", validarUsuario([3]), async (req, res) => {
    try {
        const id = req.user.id;

        // Obtener solicitudes (pendientes, aceptadas, rechazadas y expulsadas) del empleado
        const sql = `
            SELECT
                en.id AS id_solicitud,
                en.estado,
                en.created_at,
                n.id AS id_negocio,
                n.nombre AS nombre_negocio,
                n.imagen_url,
                n.numero_contacto,
                n.biografia,
                u.nombre AS nombre_vendedor,
                u.apellido AS apellido_vendedor
            FROM empleados_negocios en
            INNER JOIN negocios n ON en.negocio_id = n.id
            LEFT JOIN usuarios u ON n.user_vendedor = u.id
            WHERE en.usuario_id = ?
              AND en.estado IN ('pendiente', 'aceptada', 'rechazada', 'expulsada')
              AND n.eliminado = 0
            ORDER BY en.created_at DESC
        `;

        const [rows] = await db.query(sql, [id]);
        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.get("/solicitudes/:id_negocio", validarUsuario([2]), async (req, res) => {
    try {
        const id_negocio = Number(req.params.id_negocio);

        if (!Number.isInteger(id_negocio) || id_negocio <= 0) {
            return res.status(400).json({
                error: "El id del negocio debe ser un entero positivo"
            });
        }

        const negocioCheck = await verificarNegocioDeVendedor(id_negocio, req.user.id);
        if (!negocioCheck.ok) {
            return res.status(negocioCheck.status).json({ error: negocioCheck.error });
        }

        // Obtener todas las solicitudes enviadas por el vendedor para este negocio
        const sql = `
            SELECT
                en.id AS id_solicitud,
                en.estado,
                en.created_at,
                u.id AS id_empleado,
                u.nombre,
                u.apellido,
                u.email,
                u.imagen_url
            FROM empleados_negocios en
            INNER JOIN usuarios u ON en.usuario_id = u.id
            WHERE en.negocio_id = ?
              AND en.estado IN ('pendiente', 'aceptada', 'rechazada', 'expulsada')
              AND u.eliminado = 0
              AND u.rol_id = 3
            ORDER BY en.created_at DESC
        `;

        const [solicitudes] = await db.query(sql, [id_negocio]);
        return res.status(200).json(solicitudes);
    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.get("/:id_negocio", validarUsuario([2]), async (req, res) => {
    try {
        const id_negocio = Number(req.params.id_negocio);

        if (!Number.isInteger(id_negocio) || id_negocio <= 0) {
            return res.status(400).json({
                error: "El id del negocio debe ser un entero positivo"
            });
        }

        const negocioCheck = await verificarNegocioDeVendedor(id_negocio, req.user.id);
        if (!negocioCheck.ok) {
            return res.status(negocioCheck.status).json({ error: negocioCheck.error });
        }

        const pagina = Math.max(1, Number(req.query.pagina) || 1);
        const limit = Math.max(1, Number(req.query.limit) || 6);
        const offset = (pagina - 1) * limit;

        const sqlCount = `
            SELECT COUNT(*) AS total
            FROM empleados_negocios en
            INNER JOIN usuarios u ON en.usuario_id = u.id
            WHERE en.negocio_id = ?
              AND en.estado = 'aceptada'
              AND u.eliminado = 0
              AND u.rol_id = 3
        `;
        const [[{ total }]] = await db.query(sqlCount, [id_negocio]);

        const sql = `
            SELECT
                u.id,
                u.nombre,
                u.apellido,
                u.email,
                u.imagen_url,
                en.estado,
                en.created_at
            FROM empleados_negocios en
            INNER JOIN usuarios u ON en.usuario_id = u.id
            WHERE en.negocio_id = ?
              AND en.estado = 'aceptada'
              AND u.eliminado = 0
              AND u.rol_id = 3
            ORDER BY u.nombre ASC, u.apellido ASC
            LIMIT ? OFFSET ?
        `;

        const [empleados] = await db.query(sql, [id_negocio, limit, offset]);
        return res.status(200).json({
            empleados,
            total,
            pagina,
            totalPaginas: Math.max(1, Math.ceil(total / limit))
        });
    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.post("/solicitud", validarUsuario([2]), async (req, res) => {
    try {
        const { email, id_negocio } = req.body;

        // Validar datos obligatorios
        if (!email || !id_negocio) {
            return res.status(400).json({
                error: "El email y el id del negocio son obligatorios"
            });
        }

        // Verificar que el negocio pertenezca al vendedor autenticado
        const negocioCheck = await verificarNegocioDeVendedor(id_negocio, req.user.id);
        if (!negocioCheck.ok) {
            return res.status(negocioCheck.status).json({ error: negocioCheck.error });
        }

        // Buscar al empleado por email
        const usuarioCheck = await verificarUsuarioActivoPorEmail(email, 3);
        if (!usuarioCheck.ok) {
            return res.status(usuarioCheck.status).json({ error: usuarioCheck.error });
        }

        const id_empleado = usuarioCheck.usuario.id;

        // Comprobar si ya existe una vinculación
        const vinculacionCheck = await verificarVinculacionExistente(id_empleado, id_negocio);
        if (!vinculacionCheck.ok) {
            return res.status(vinculacionCheck.status).json({
                error: vinculacionCheck.error,
                estado: vinculacionCheck.estado
            });
        }

        // Crear solicitud de vinculación
        await db.query(
            `INSERT INTO empleados_negocios (usuario_id, negocio_id, estado)
             VALUES (?, ?, 'pendiente')`,
            [id_empleado, id_negocio]
        );

        return res.status(200).json({
            message: "Solicitud enviada correctamente"
        });

    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.put("/respuesta", validarUsuario([3]), async (req, res) => {
    try {
        const id_empleado = req.user.id;
        const { id_negocio, respuesta } = req.body;
        const respuestasValidas = ["aceptada", "rechazada"];

        // Validar datos obligatorios
        if (!id_negocio) {
            return res.status(400).json({
                error: "El id del negocio es obligatorio"
            });
        }

        if (!respuesta) {
            return res.status(400).json({
                error: "La respuesta es obligatoria"
            });
        }

        if (!respuestasValidas.includes(respuesta)) {
            return res.status(400).json({
                error: "Respuesta no valida"
            });
        }

        // Buscar la solicitud pendiente
        const solicitudCheck = await verificarSolicitudPendiente(id_empleado, id_negocio);
        if (!solicitudCheck.ok) {
            return res.status(solicitudCheck.status).json({ error: solicitudCheck.error });
        }

        // Actualizar solicitud
        await db.query(
            `UPDATE empleados_negocios
             SET estado = ?
             WHERE id = ?`,
            [respuesta, solicitudCheck.solicitud.id]
        );

        const message = respuesta === "aceptada"
            ? "Te has vinculado correctamente al negocio"
            : "Has rechazado la solicitud correctamente";

        return res.status(200).json({
            message
        });

    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.put("/desvincular", validarUsuario([2]), async (req, res) => {
    try {
        const { email, id_negocio } = req.body;

        // Validar datos obligatorios
        if (!email || !id_negocio) {
            return res.status(400).json({
                error: "El email y el id del negocio son obligatorios"
            });
        }

        // Verificar que el negocio pertenezca al vendedor autenticado
        const negocioCheck = await verificarNegocioDeVendedor(id_negocio, req.user.id);
        if (!negocioCheck.ok) {
            return res.status(negocioCheck.status).json({ error: negocioCheck.error });
        }

        // Buscar al empleado por email
        const usuarioCheck = await verificarUsuarioActivoPorEmail(email, 3);
        if (!usuarioCheck.ok) {
            return res.status(usuarioCheck.status).json({ error: usuarioCheck.error });
        }

        const id_empleado = usuarioCheck.usuario.id;

        // Verificar que exista una vinculación aceptada
        const vinculacionCheck = await verificarVinculacionAceptada(id_empleado, id_negocio);
        if (!vinculacionCheck.ok) {
            return res.status(vinculacionCheck.status).json({ error: vinculacionCheck.error });
        }

        // Desvincular al empleado
        await db.query(
            `UPDATE empleados_negocios
            SET estado = 'expulsada'
            WHERE usuario_id = ?
            AND negocio_id = ?
            AND estado = 'aceptada'`,
            [id_empleado, id_negocio]
        );

        return res.status(200).json({
            message: "Empleado desvinculado correctamente del negocio"
        });

    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

module.exports = router;