const router = require("express").Router();
const db = require("../config/db");
const fileUpload = require('express-fileupload');

const { validarUsuario } = require("../middlewares/auth");
const { guardarArchivo, reemplazarArchivo} = require("../gestionarImagenes/gestion");

router.use(fileUpload({
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    abortOnLimit: true,
    responseOnLimit: 'El archivo es demasiado grande. El tamaño máximo permitido es de 5MB.'
}));

router.get("/", async (req, res) => {
    try {
        const limite = Number(req.query.limit);
        const userVendedor = Number(req.query.user_vendedor);
        let sqlNegocios = "SELECT * FROM negocios WHERE eliminado = 0";
        const params = [];

        if (Number.isInteger(userVendedor) && userVendedor > 0) {
            sqlNegocios += " AND user_vendedor = ?";
            params.push(userVendedor);
        }

        // Si llega un limite valido en la URL, restringe la cantidad de negocios
        if (Number.isInteger(limite) && limite > 0) {
            sqlNegocios += " LIMIT ?";
            params.push(limite);
        }

        const [negocios] = await db.query(sqlNegocios, params);

        if (negocios.length === 0) {
            return res.status(200).json([]);
        }

        const ids = negocios.map((n) => n.id);
        const [horarios] = await db.query(
            `SELECT id, negocio_id, dia, horario_apertura, horario_clausura, activo
             FROM tablero_horarios
             WHERE negocio_id IN (?)
             ORDER BY FIELD(dia, 'L', 'MA', 'MI', 'J', 'V', 'S', 'D')`,
            [ids]
        );

        const horariosPorNegocio = new Map();
        for (const horario of horarios) {
            if (!horariosPorNegocio.has(horario.negocio_id)) {
                horariosPorNegocio.set(horario.negocio_id, []);
            }
            horariosPorNegocio.get(horario.negocio_id).push({
                id: horario.id,
                dia: horario.dia,
                horario_apertura: horario.horario_apertura,
                horario_clausura: horario.horario_clausura,
                activo: horario.activo
            });
        }

        const resultado = negocios.map((negocio) => ({
            ...negocio,
            horarios: horariosPorNegocio.get(negocio.id) ?? []
        }));

        return res.status(200).json(resultado);
    } catch (error) {
        console.error("Error al obtener negocios:", error);

        return res.status(500).json({
            error: "Error interno del servidor"
        });
    }
});

router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const negocioIdNum = Number(id);
        if (!id || Number.isNaN(negocioIdNum)) {
            return res.status(400).json({
                error: "Se requiere un id de negocio válido"
            });
        }

        const [negocios] = await db.query(
            `SELECT *
             FROM negocios
             WHERE id = ? AND eliminado = 0`,
            [negocioIdNum]
        );

        if (negocios.length === 0) {
            return res.status(404).json({
                error: "No se encontró el negocio"
            });
        }

        const [horarios] = await db.query(
            `SELECT id, dia, horario_apertura, horario_clausura, activo
             FROM tablero_horarios
             WHERE negocio_id = ?
             ORDER BY FIELD(dia, 'L', 'MA', 'MI', 'J', 'V', 'S', 'D')`,
            [negocioIdNum]
        );

        const negocio = {
            ...negocios[0],
            horarios
        };

        return res.status(200).json(negocio);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});


router.post("/", validarUsuario([2]), async (req, res) => {
    try {
        const { nombre, numero_contacto, biografia } = req.body;
        const img = req.files?.imagen;
        const user_vendedor = req.user.id;

        if (!nombre) {
            return res.status(400).json({
                error: "El nombre del negocio es obligatorio"
            });
        }

        const sqlNegocio = `
            INSERT INTO negocios
                (nombre, numero_contacto, biografia, user_vendedor)
            VALUES (?, ?, ?, ?)
        `;

        const [resultNegocio] = await db.query(sqlNegocio, [
            nombre,
            numero_contacto || null,
            biografia || null,
            user_vendedor
        ]);

        const negocioId = resultNegocio.insertId;

        const DIAS_SEMANA = ["L", "MA", "MI", "J", "V", "S", "D"];
        const HORARIO_APERTURA_DEFAULT = "08:00:00";
        const HORARIO_CLAUSURA_DEFAULT = "17:00:00";

        const valoresHorarios = DIAS_SEMANA.map((dia) => [
            dia,
            HORARIO_APERTURA_DEFAULT,
            HORARIO_CLAUSURA_DEFAULT,
            negocioId,
            1
        ]);

        const sqlHorarios = `
            INSERT INTO tablero_horarios
                (dia, horario_apertura, horario_clausura, negocio_id, activo)
            VALUES ?
        `;

        await db.query(sqlHorarios, [valoresHorarios]);

        if (img) {
            try {
                const nombreArchivo = await guardarArchivo(img, resultNegocio.insertId, 'negocios');
                const urlImagen = `/uploads/negocios/${nombreArchivo}`;

                const actualizarImagenSql = "UPDATE negocios SET imagen_url = ? WHERE id = ?";
                console.log(urlImagen, resultNegocio.insertId);
                await db.query(actualizarImagenSql, [urlImagen, resultNegocio.insertId]);
            } catch (error) {
                return res.status(500).json({ error: error.message });
            }
        }

        return res.status(201).json({
            message: "Negocio creado con éxito",
            id: negocioId
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.put("/:id", validarUsuario([2]), async (req, res) => {
    try {
        const { id } = req.params;
        const id_usuario = req.user.id;
        const { nombre, numero_contacto, biografia } = req.body;
        const img = req.files?.imagen;

        // Validar ID de ruta
        if (!id  || Number(id) <= 0) {
            return res.status(400).json({
                error: "El id del negocio no es válido"
            });
        }

        // Validar campos obligatorios
        if (!nombre || typeof nombre !== 'string') {
            return res.status(400).json({
                error: "El nombre del negocio es obligatorio y debe ser un string"
            });
        }

        // Verificar que el negocio exista y pertenezca al vendedor
        const [negocios] = await db.query(
            `SELECT id, imagen_url FROM negocios
             WHERE id = ? AND user_vendedor = ? AND eliminado = 0`,
            [id, id_usuario]
        );

        if (negocios.length === 0) {
            return res.status(404).json({
                error: "No se encontró el negocio o no tienes permisos sobre él"
            });
        }

        // Actualizar imagen si se recibió una
        let imagen_url = null;
        if (img) {
            const nombreArchivo = await reemplazarArchivo(img, negocios[0].imagen_url, id, 'negocios');
            imagen_url = `/uploads/negocios/${nombreArchivo}`;
        }

        // Actualizar negocio
        let sql;
        let parametros;

        if (img) {
            sql = `
                UPDATE negocios
                SET nombre = ?, imagen_url = ?, numero_contacto = ?, biografia = ?
                WHERE id = ? AND user_vendedor = ? AND eliminado = 0
            `;

            parametros = [
                nombre,
                imagen_url,
                numero_contacto || null,
                biografia || null,
                id,
                id_usuario
            ];
        } else {
            sql = `
                UPDATE negocios
                SET nombre = ?, numero_contacto = ?, biografia = ?
                WHERE id = ? AND user_vendedor = ? AND eliminado = 0
            `;

            parametros = [
                nombre,
                numero_contacto || null,
                biografia || null,
                id,
                id_usuario
            ];
        }

        await db.query(sql, parametros);

        return res.status(200).json({
            message: "Negocio actualizado con éxito"
        });

    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.delete("/:id", validarUsuario([2]), async (req, res) => {
    try {
        const { id } = req.params;
        const id_usuario = req.user.id;

        // Validar ID de ruta
        if (!id) {
            return res.status(400).json({
                error: "El id del negocio no es válido"
            });
        }

        // Verificar que el negocio exista y pertenezca al vendedor antes de eliminarlo
        const [negocios] = await db.query(
            `SELECT id FROM negocios
             WHERE id = ? AND user_vendedor = ? AND eliminado = 0`,
            [id, id_usuario]
        );

        if (negocios.length === 0) {
            return res.status(404).json({
                error: "No se encontró el negocio o no tienes permisos sobre él"
            });
        }

        const sql = `
            UPDATE negocios
            SET eliminado = 1
            WHERE id = ? AND user_vendedor = ? AND eliminado = 0
        `;

        await db.query(sql, [id, id_usuario]);

        await db.query(
            `UPDATE productos
             SET eliminado = 1
             WHERE negocio_id = ? AND eliminado = 0`,
            [id]
        );

        return res.status(200).json({
            message: "Negocio eliminado con éxito"
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

module.exports = router;