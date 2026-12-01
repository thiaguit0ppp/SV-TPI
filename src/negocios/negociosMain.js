const router = require("express").Router();
const db = require("../config/db");
const { validarUsuario } = require("../middlewares/auth");

router.get("/", async (req, res) => {
    try {
        const sql = "SELECT * FROM negocios WHERE eliminado = 0";
        const [rows] = await db.query(sql);
        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.post("/", validarUsuario([2]), async (req, res) => {
    try {
        const { nombre, imagen_url, numero_contacto, biografia, ubicacion_id } = req.body;
        const user_vendedor = req.user.id;

        if (!nombre || !ubicacion_id) {
            return res.status(400).json({
                error: "El nombre y la ubicación del negocio son obligatorios"
            });
        }

        const sql = `
            INSERT INTO negocios
                (nombre, imagen_url, numero_contacto, biografia, user_vendedor, ubicacion_id)
            VALUES (?, ?, ?, ?, ?, ?)
        `;

        const [rows] = await db.query(sql, [
            nombre,
            imagen_url || null,
            numero_contacto || null,
            biografia || null,
            user_vendedor,
            ubicacion_id
        ]);

        return res.status(201).json({
            message: "Negocio creado con éxito",
            id: rows.insertId
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.put("/:id", validarUsuario([2]), async (req, res) => {
    try {
        const { id } = req.params;
        const id_usuario = req.user.id;
        const { nombre, imagen_url, numero_contacto, biografia } = req.body;

        // Validar ID de ruta
        if (!id) {
            return res.status(400).json({
                error: "El id del negocio no es válido"
            });
        }

        // Validar campos obligatorios antes de actualizar
        if (!nombre) {
            return res.status(400).json({
                error: "El nombre y la ubicación del negocio son obligatorios"
            });
        }

        // Verificar que el negocio exista, no esté eliminado y pertenezca al vendedor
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
            SET nombre = ?, imagen_url = ?, numero_contacto = ?, biografia = ?
            WHERE id = ? AND user_vendedor = ? AND eliminado = 0
        `;

        await db.query(sql, [
            nombre,
            imagen_url || null,
            numero_contacto || null,
            biografia || null,
            id,
            id_usuario
        ]);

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

        return res.status(200).json({
            message: "Negocio eliminado con éxito"
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

module.exports = router;