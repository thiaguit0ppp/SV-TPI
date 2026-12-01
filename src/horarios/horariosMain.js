const router = require("express").Router();
const db = require("../config/db");
const { validarUsuario } = require("../middlewares/auth");

const DIAS_VALIDOS = ["L", "MA", "MI", "J", "V", "S", "D"];
const REGEX_HORA = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

router.put("/modificarHorario/:negocio_id", validarUsuario([2]), async (req, res) => {
    try {
        const id_usuario = req.user.id;
        const { negocio_id } = req.params;
        const { horario_apertura, horario_clausura } = req.body;

        const negocioIdNum = Number(negocio_id);
        if (!negocio_id || !Number.isInteger(negocioIdNum) || negocioIdNum <= 0) {
            return res.status(400).json({
                error: "El id del negocio no es válido"
            });
        }

        if (typeof horario_apertura !== "string" || typeof horario_clausura !== "string") {
            return res.status(400).json({
                error: "Los horarios de apertura y clausura deben ser texto en formato HH:MM o HH:MM:SS"
            });
        }

        const aperturaTrim = horario_apertura.trim();
        const clausuraTrim = horario_clausura.trim();

        if (!REGEX_HORA.test(aperturaTrim) || !REGEX_HORA.test(clausuraTrim)) {
            return res.status(400).json({
                error: "Los horarios de apertura y clausura deben tener un formato válido (HH:MM o HH:MM:SS)"
            });
        }

        const aperturaHora = aperturaTrim.length === 5 ? `${aperturaTrim}:00` : aperturaTrim; const clausuraHora = clausuraTrim.length === 5 ? `${clausuraTrim}:00` : clausuraTrim;

        if (clausuraHora <= aperturaHora) {
            return res.status(400).json({
                error: "El horario de clausura debe ser posterior al horario de apertura"
            });
        }

        const [negocios] = await db.query(
            `SELECT id FROM negocios
             WHERE id = ? AND user_vendedor = ? AND eliminado = 0`,
            [negocioIdNum, id_usuario]
        );

        if (negocios.length === 0) {
            return res.status(404).json({
                error: "No se encontró el negocio o no tienes permisos sobre él"
            });
        }

        const [result] = await db.query(
            `UPDATE tablero_horarios
             SET horario_apertura = ?, horario_clausura = ?
             WHERE negocio_id = ?`,
            [aperturaHora, clausuraHora, negocioIdNum]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                error: "No se encontraron registros de horarios para este negocio"
            });
        }

        return res.status(200).json({
            message: "Horarios actualizados con éxito para todos los días",
            dias_actualizados: result.affectedRows
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.put("/modificarDia/:negocio_id", validarUsuario([2]), async (req, res) => {
    try {
        const id_usuario = req.user.id;
        const { negocio_id } = req.params;
        const { dia, activo } = req.body;

        const negocioIdNum = Number(negocio_id);
        if (!negocio_id || !Number.isInteger(negocioIdNum) || negocioIdNum <= 0) {
            return res.status(400).json({
                error: "El id del negocio no es válido"
            });
        }

        const diaNormalizado = typeof dia === "string" ? dia.trim().toUpperCase() : "";
        if (!DIAS_VALIDOS.includes(diaNormalizado)) {
            return res.status(400).json({
                error: "El día debe ser uno de: L, MA, MI, J, V, S, D"
            });
        }

        if (typeof activo !== "number" || (activo !== 0 && activo !== 1)) {
            return res.status(400).json({
                error: "El campo activo debe ser un número: 1 (activo) o 0 (inactivo)"
            });
        }

        const [negocios] = await db.query(
            `SELECT id FROM negocios
             WHERE id = ? AND user_vendedor = ? AND eliminado = 0`,
            [negocioIdNum, id_usuario]
        );

        if (negocios.length === 0) {
            return res.status(404).json({
                error: "No se encontró el negocio o no tienes permisos sobre él"
            });
        }

        const [result] = await db.query(
            `UPDATE tablero_horarios
             SET activo = ?
             WHERE negocio_id = ? AND dia = ?`,
            [activo, negocioIdNum, diaNormalizado]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                error: "No se encontró el registro del día para este negocio"
            });
        }

        return res.status(200).json({
            message: "Estado del día actualizado con éxito",
            dia: diaNormalizado,
            activo
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

module.exports = router;