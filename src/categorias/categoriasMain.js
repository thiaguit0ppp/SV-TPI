const router = require("express").Router();
const db = require("../config/db");

const { validarUsuario } = require("../middlewares/auth");

router.get("/", async (req, res) => {
    try {
        const limite = Number(req.query.limit);
        let sql = "SELECT id, nombre_cat FROM categorias WHERE eliminado = 0";
        const params = [];
        
        // Si llega un limite valido en la URL, restringe la cantidad de categorias
        if (Number.isInteger(limite) && limite > 0) {
            sql += " LIMIT ?";
            params.push(limite);
        }

        const [rows] = await db.query(sql, params);
        res.status(200).json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post("/", validarUsuario([1]), async (req, res) => {
    try {
        const { nombre } = req.body;

        if (!nombre || typeof nombre !== "string" || !nombre.trim()) {
            return res.status(400).json({ error: "El nombre de la categoría es obligatorio" });
        }

        const nombreLimpio = nombre.trim();
        const sql = "INSERT INTO categorias (nombre_cat) VALUES (?)";
        const [rows] = await db.query(sql, [nombreLimpio]);

        res.status(201).json({
            message: "Categoría creada exitosamente",
            categoria: { id: rows.insertId, nombre: nombreLimpio }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.put("/:id", validarUsuario([1]), async (req, res) => {
    try {
        const idNum = Number(req.params.id);
        const { nombre } = req.body;

        if (!req.params.id || Number.isNaN(idNum) || !Number.isInteger(idNum) || idNum <= 0) {
            return res.status(400).json({ error: "El id debe ser un número mayor a 0" });
        }

        if (!nombre || typeof nombre !== "string" || !nombre.trim()) {
            return res.status(400).json({ error: "El nombre de la categoría es obligatorio" });
        }

        const nombreLimpio = nombre.trim();
        const sql = "UPDATE categorias SET nombre_cat = ? WHERE id = ? AND eliminado = 0";
        const [result] = await db.query(sql, [nombreLimpio, idNum]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: "Categoría no encontrada" });
        }

        res.status(200).json({ message: "Categoría actualizada exitosamente" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.delete("/:id", validarUsuario([1]), async (req, res) => {
    try {
        const idNum = Number(req.params.id);

        if (!req.params.id || Number.isNaN(idNum) || !Number.isInteger(idNum) || idNum <= 0) {
            return res.status(400).json({ error: "El id debe ser un número mayor a 0" });
        }

        const sql = "UPDATE categorias SET eliminado = 1 WHERE id = ? AND eliminado = 0";
        const [result] = await db.query(sql, [idNum]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: "Categoría no encontrada" });
        }

        res.status(200).json({ message: "Categoría eliminada exitosamente" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;