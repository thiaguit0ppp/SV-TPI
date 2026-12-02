const router = require("express").Router();
const db = require("../config/db");
const { validarUsuario } = require("../middlewares/auth");

router.get("/:resena_id", async (req, res) => {
    try {
        const resena_id = Number(req.params.resena_id);

        if (!Number.isInteger(resena_id) || resena_id <= 0) {
            return res.status(400).json({
                error: "El resena_id debe ser un número entero mayor a 0"
            });
        }

        const sql = `
            SELECT
                c.*,
                CASE
                    WHEN c.es_negocio = 1 THEN n.nombre
                    ELSE u.nombre
                END AS nombre,

                CASE
                    WHEN c.es_negocio = 1 THEN n.imagen_url
                    ELSE u.imagen_url
                END AS imagen_url

            FROM comentarios c

            LEFT JOIN usuarios u ON c.usuario_id = u.id
            LEFT JOIN resenas r ON c.resena_id = r.id
            LEFT JOIN productos p ON r.producto_id = p.id
            LEFT JOIN negocios n ON p.negocio_id = n.id

            WHERE c.resena_id = ?
            AND c.eliminado = 0

            ORDER BY c.id DESC
        `;

        const [rows] = await db.query(sql, [resena_id]);

        return res.status(200).json(rows);

    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.post("/", validarUsuario([2, 3, 4]), async (req, res) => {
    try {
        const usuario_id = req.user.id;
        const rolId = req.user.rol_id;

        const { comentario, resena_id } = req.body;
        const resenaIdNum = Number(resena_id);

        // Validar comentario
        if (
            !comentario ||
            typeof comentario !== "string" ||
            !comentario.trim()
        ) {
            return res.status(400).json({
                error: "El comentario es obligatorio"
            });
        }

        const comentarioLimpio = comentario.trim();

        if (comentarioLimpio.length > 200) {
            return res.status(400).json({
                error: "El comentario no puede superar los 200 caracteres"
            });
        }

        // Validar resena_id
        if (
            resena_id === undefined ||
            resena_id === null ||
            !Number.isInteger(resenaIdNum) ||
            resenaIdNum <= 0
        ) {
            return res.status(400).json({
                error: "El resena_id debe ser un número entero mayor a 0"
            });
        }

        // Obtener la reseña y el negocio al que pertenece su producto
        const [resenas] = await db.query(
            `SELECT p.negocio_id
            FROM resenas r
            INNER JOIN productos p
                ON p.id = r.producto_id
            INNER JOIN negocios n
                ON n.id = p.negocio_id
            WHERE r.id = ?
                AND r.eliminado = 0
                AND p.eliminado = 0
                AND n.eliminado = 0
            LIMIT 1`,
            [resenaIdNum]
        );

        if (resenas.length === 0) {
            return res.status(404).json({
                error: "La reseña no existe o no está disponible"
            });
        }

        const negocioId = resenas[0].negocio_id;

        // Validar permisos según el rol
        if (rolId === 2) {

            // El usuario debe ser el vendedor propietario del negocio
            const [negocios] = await db.query(
                `SELECT id
                FROM negocios
                WHERE id = ?
                    AND user_vendedor = ?
                    AND eliminado = 0
                LIMIT 1`,
                [negocioId, usuario_id]
            );

            if (negocios.length === 0) {
                return res.status(403).json({
                    error: "No tienes permisos para comentar en esta reseña"
                });
            }

        } else if (rolId === 3) {

            // El usuario debe ser empleado aceptado de ese negocio
            const [empleados] = await db.query(
                `SELECT id
                FROM empleados_negocios
                WHERE usuario_id = ?
                    AND negocio_id = ?
                    AND estado = 'aceptada'
                LIMIT 1`,
                [usuario_id, negocioId]
            );

            if (empleados.length === 0) {
                return res.status(403).json({
                    error: "No tienes permisos para comentar en esta reseña"
                });
            }
        }

        // Mantener la lógica original para es_negocio
        const es_negocio = rolId === 4 ? 0 : 1;

        const sql = `
            INSERT INTO comentarios
                (comentario, es_negocio, resena_id, usuario_id)
            VALUES (?, ?, ?, ?)
        `;

        const [rows] = await db.query(sql, [
            comentarioLimpio,
            es_negocio,
            resenaIdNum,
            usuario_id
        ]);

        return res.status(201).json({
            message: "Comentario creado con éxito",
            id: rows.insertId
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            error: "Error interno del servidor"
        });
    }
});

router.delete("/:id", validarUsuario([1]), async (req, res) => {
    try {
        const idNum = Number(req.params.id);

        if (!req.params.id || Number.isNaN(idNum) || !Number.isInteger(idNum) || idNum <= 0) {
            return res.status(400).json({ error: "El id debe ser un número entero mayor a 0" });
        }

        const sql = "UPDATE comentarios SET eliminado = 1 WHERE id = ? AND eliminado = 0";
        const [result] = await db.query(sql, [idNum]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: "Comentario no encontrado" });
        }

        res.status(200).json({ message: "Comentario eliminado con éxito" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;