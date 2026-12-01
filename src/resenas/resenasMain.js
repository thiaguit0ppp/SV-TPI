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
        const sql = "SELECT * FROM resenas WHERE eliminado = 0";

        const [rows] = await db.query(sql);

        return res.status(200).json(rows);

    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.post("/", validarUsuario([4]), async (req, res) => {
    try {
        const cliente_id = req.user.id;
        const { puntuacion, texto, producto_id } = req.body;

        const img = req.files?.imagen;

        // Validar puntuación
        if (puntuacion < 1 || puntuacion > 5 || puntuacion === undefined) {
            return res.status(400).json({
                error: "La puntuación debe estar entre 1 y 5"
            });
        }

        // Validar texto
        if (!texto || typeof texto !== "string" ||
            texto.trim().length === 0 || texto.length > 200) {
            return res.status(400).json({
                error: "El texto es obligatorio y debe tener como máximo 200 caracteres"
            });
        }

        // Validar producto_id
        if (!producto_id || Number(producto_id) <= 0) {
            return res.status(400).json({
                error: "El ID del producto no es válido"
            });
        }

        const sql = `
            INSERT INTO resenas
            (puntuacion, texto, producto_id, cliente_id)
            VALUES (?, ?, ?, ?)
        `;
        
        const [rows] = await db.query(sql, [
            puntuacion,
            texto.trim(),
            producto_id,
            cliente_id
        ]);

         if (img) {
            try {
                const nombreArchivo = await guardarArchivo(img, rows.insertId, 'resenas');
                const urlImagen = `/uploads/resenas/${nombreArchivo}`;

                const actualizarImagenSql = "UPDATE resenas SET imagen_url = ? WHERE id = ?";
                console.log(urlImagen, rows.insertId);
                await db.query(actualizarImagenSql, [urlImagen, rows.insertId]);
            } catch (error) {
                return res.status(500).json({ error: error.message });
            }
        }
        return res.status(201).json({
            message: "Reseña creada con éxito",
            id: rows.insertId
        });

    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.put("/:id", validarUsuario([4]), async (req, res) => {
    try {
        const id_user = req.user.id;
        const { id } = req.params;
        const { puntuacion, texto } = req.body;
        const img = req.files?.imagen;

        // Validar ID
        if (!id || Number(id) <= 0) {
            return res.status(400).json({
                error: "El ID de la reseña no es válido"
            });
        }img

        // Validar puntuación
        if (puntuacion === undefined || puntuacion < 1 || puntuacion > 5) {
            return res.status(400).json({
                error: "La puntuación debe estar entre 1 y 5"
            });
        }

        // Validar texto
        if (!texto || typeof texto !== "string" ||
            texto.trim().length === 0 || texto.length > 200) {
            return res.status(400).json({
                error: "El texto es obligatorio y debe tener como máximo 200 caracteres"
            });
        }

        // Verificar que la reseña exista y pertenezca al cliente
        const [resenas] = await db.query(
            `SELECT id, imagen_url FROM resenas
             WHERE id = ? AND cliente_id = ? AND eliminado = 0`,
            [id, id_user]
        );

        if (resenas.length === 0) {
            return res.status(404).json({
                error: "No se encontró la reseña o no tienes permisos sobre ella"
            });
        }

        // Actualizar imagen si se recibió una
        let imagen_url = null;

        if (img) {
            const nombreArchivo = await reemplazarArchivo(
                img,
                resenas[0].imagen_url,
                id,
                'resenas'
            );

            imagen_url = `/uploads/resenas/${nombreArchivo}`;
        }

        // Actualizar reseña
        let sql;
        let parametros;

        if (img) {
            sql = `
                UPDATE resenas
                SET puntuacion = ?, texto = ?, imagen_url = ?
                WHERE id = ? AND cliente_id = ? AND eliminado = 0
            `;

            parametros = [
                puntuacion,
                texto.trim(),
                imagen_url,
                id,
                id_user
            ];
        } else {
            sql = `
                UPDATE resenas
                SET puntuacion = ?, texto = ?
                WHERE id = ? AND cliente_id = ? AND eliminado = 0
            `;

            parametros = [
                puntuacion,
                texto.trim(),
                id,
                id_user
            ];
        }

        await db.query(sql, parametros);

        return res.status(200).json({
            message: "Reseña actualizada con éxito"
        });

    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.delete("/:id", validarUsuario([1]), async (req, res) => {
    try {
        const { id } = req.params;

        // Validar ID
        if (!id || Number(id) <= 0) {
            return res.status(400).json({
                error: "El ID de la reseña no es válido"
            });
        }

        // Verificar que la reseña exista
        const [resenas] = await db.query(
            "SELECT id FROM resenas WHERE id = ? AND eliminado = 0",
            [id]
        );

        if (resenas.length === 0) {
            return res.status(404).json({
                error: "No se encontró la reseña"
            });
        }

        const sql = "UPDATE resenas SET eliminado = 1 WHERE id = ?";

        await db.query(sql, [id]);

        return res.status(200).json({
            message: "Reseña eliminada con éxito"
        });

    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

module.exports = router;
