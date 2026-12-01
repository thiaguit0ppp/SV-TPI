const router = require("express").Router();
const db = require("../config/db");
const { validarUsuario } = require("../middlewares/auth");

const MARCAS_VALIDAS = ["Visa", "Mastercard"];

router.get("/", validarUsuario([4]), async (req, res) => {
    try {
        const usuarioId = req.user.id;
        const sql = "SELECT * FROM tarjetas WHERE usuario_id = ? ORDER BY predeterminada DESC, id DESC";

        const [rows] = await db.query(sql, [usuarioId]);
        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.post("/", validarUsuario([4]), async (req, res) => {
    try {
        const usuarioId = req.user.id;
        const {
            marca,
            alias,
            titular,
            digitos,
            mes_vencimiento,
            anio_vencimiento,
            predeterminada = false
        } = req.body;

        if (
            !marca ||
            !alias ||
            !titular ||
            !digitos ||
            mes_vencimiento === undefined ||
            anio_vencimiento === undefined
        ) {
            return res.status(400).json({
                error: "Todos los campos obligatorios deben estar completos"
            });
        }

        if (!MARCAS_VALIDAS.includes(marca)) {
            return res.status(400).json({
                error: "Marca inválida. Debe ser 'Visa' o 'Mastercard'"
            });
        }

        const mes = Number(mes_vencimiento);
        const anio = Number(anio_vencimiento);

        if (!Number.isInteger(mes) || mes < 1 || mes > 12) {//Number.isInteger(mes) verifica que sea un NUMERO ENTERO para evitar casos como null o 4.4
            return res.status(400).json({
                error: "El mes de vencimiento debe estar entre 1 y 12"
            });
        }

        if (!Number.isInteger(anio) || anio < 2000 || anio > 2099) {
            return res.status(400).json({
                error: "El año de vencimiento debe estar entre 2000 y 2099"
            });
        }

        if (typeof predeterminada !== "boolean") {
            return res.status(400).json({
                error: "El campo 'predeterminada' debe ser un booleano (true o false)"
            });
        }

        const esPredeterminada = predeterminada ? 1 : 0;

        if (esPredeterminada === 1) {
            await db.query(
                "UPDATE tarjetas SET predeterminada = 0 WHERE usuario_id = ?",
                [usuarioId]
            );
        }

        const sql = `
            INSERT INTO tarjetas (
                marca,
                alias,
                titular,
                digitos,
                mes_vencimiento,
                anio_vencimiento,
                predeterminada,
                usuario_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;

        const [rows] = await db.query(sql, [
            marca,
            alias,
            titular,
            String(digitos),
            mes,
            anio,
            esPredeterminada,
            usuarioId
        ]);

        return res.status(201).json({
            message: "Tarjeta creada con éxito",
            id: rows.insertId
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.put("/:id", validarUsuario([4]), async (req, res) => {
    try {
        const { id } = req.params;
        const usuarioId = req.user.id;
        const {
            marca,
            alias,
            titular,
            digitos,
            mes_vencimiento,
            anio_vencimiento,
            predeterminada = false
        } = req.body;

        if (
            !marca ||
            !alias ||
            !titular ||
            !digitos ||
            mes_vencimiento === undefined ||
            anio_vencimiento === undefined
        ) {
            return res.status(400).json({
                error: "Todos los campos obligatorios deben estar completos"
            });
        }

        if (!MARCAS_VALIDAS.includes(marca)) {
            return res.status(400).json({
                error: "Marca inválida. Debe ser 'Visa' o 'Mastercard'"
            });
        }

        const mes = Number(mes_vencimiento);
        const anio = Number(anio_vencimiento);

        if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
            return res.status(400).json({
                error: "El mes de vencimiento debe estar entre 1 y 12"
            });
        }

        if (!Number.isInteger(anio) || anio < 2000 || anio > 2099) {
            return res.status(400).json({
                error: "El año de vencimiento debe estar entre 2000 y 2099"
            });
        }

        if (typeof predeterminada !== "boolean") {
            return res.status(400).json({
                error: "El campo 'predeterminada' debe ser un booleano (true o false)"
            });
        }

        const [existentes] = await db.query(
            "SELECT id FROM tarjetas WHERE id = ? AND usuario_id = ?",
            [id, usuarioId]
        );

        if (existentes.length === 0) {
            return res.status(404).json({ error: "Tarjeta no encontrada" });
        }

        const esPredeterminada = predeterminada ? 1 : 0;

        if (esPredeterminada === 1) {
            await db.query(
                "UPDATE tarjetas SET predeterminada = 0 WHERE usuario_id = ?",
                [usuarioId]
            );
        }

        const sql = `
            UPDATE tarjetas
            SET
                marca = ?,
                alias = ?,
                titular = ?,
                digitos = ?,
                mes_vencimiento = ?,
                anio_vencimiento = ?,
                predeterminada = ?
            WHERE id = ? AND usuario_id = ?
        `;

        await db.query(sql, [
            marca,
            alias,
            titular,
            String(digitos),
            mes,
            anio,
            esPredeterminada,
            id,
            usuarioId
        ]);

        return res.status(200).json({ message: "Tarjeta actualizada con éxito" });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.delete("/:id", validarUsuario([4]), async (req, res) => {
    try {
        const { id } = req.params;
        const usuarioId = req.user.id;

        const [result] = await db.query(
            "DELETE FROM tarjetas WHERE id = ? AND usuario_id = ?",
            [id, usuarioId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: "Tarjeta no encontrada" });
        }

        return res.status(200).json({ message: "Tarjeta eliminada con éxito" });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

module.exports = router;