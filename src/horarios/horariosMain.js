const router = require("express").Router();
const db = require("../config/db");
const { validarUsuario } = require("../middlewares/auth");

const DIAS_VALIDOS = ["L", "MA", "MI", "J", "V", "S", "D"];
const REGEX_HORA = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

router.put("/modificarHorarios/:negocio_id", validarUsuario([2]), async (req, res) => {
    try {
        const id_usuario = req.user.id;
        const { negocio_id } = req.params;
        let horarios = req.body.horarios;

        const negocioIdNum = Number(negocio_id);
        if (!negocio_id || !Number.isInteger(negocioIdNum) || negocioIdNum <= 0) {
            return res.status(400).json({
                error: "El id del negocio no es válido"
            });
        }

        if (typeof horarios === "string") {
            horarios = JSON.parse(horarios);
        }

        if (!Array.isArray(horarios) || horarios.length === 0) {
            return res.status(400).json({
                error: "El arreglo de horarios es obligatorio"
            });
        }

        let errorValidacion = null;

        const horariosPreparados = horarios.map((item) => {
            if (!item || typeof item !== "object") {
                errorValidacion = "Cada elemento de horarios debe ser un objeto válido";
                return null;
            }

            const diaNormalizado = typeof item.dia === "string" ? item.dia.trim().toUpperCase() : "";
            if (!DIAS_VALIDOS.includes(diaNormalizado)) {
                errorValidacion = "El día debe ser uno de: L, MA, MI, J, V, S, D";
                return null;
            }

            if (typeof item.activo !== "boolean" && item.activo !== 0 && item.activo !== 1) {
                errorValidacion = "El campo activo debe ser booleano o 1/0";
                return null;
            }

            if (typeof item.horario_apertura !== "string" || typeof item.horario_clausura !== "string") {
                errorValidacion = "Los horarios de apertura y clausura deben ser texto en formato HH:MM o HH:MM:SS";
                return null;
            }

            const aperturaTrim = item.horario_apertura.trim();
            const clausuraTrim = item.horario_clausura.trim();

            if (!REGEX_HORA.test(aperturaTrim) || !REGEX_HORA.test(clausuraTrim)) {
                errorValidacion = "Los horarios de apertura y clausura deben tener un formato válido (HH:MM o HH:MM:SS)";
                return null;
            }

            const aperturaHora = aperturaTrim.length === 5 ? `${aperturaTrim}:00` : aperturaTrim;
            const clausuraHora = clausuraTrim.length === 5 ? `${clausuraTrim}:00` : clausuraTrim;

            if (clausuraHora <= aperturaHora) {
                errorValidacion = "El horario de clausura debe ser posterior al horario de apertura";
                return null;
            }

            const activoNum = item.activo === true || item.activo === 1 ? 1 : 0;

            return {
                dia: diaNormalizado,
                horario_apertura: aperturaHora,
                horario_clausura: clausuraHora,
                activo: activoNum
            };
        });

        if (errorValidacion) {
            return res.status(400).json({
                error: errorValidacion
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

        let totalActualizados = 0;

        await Promise.all(
            horariosPreparados.map(async (reg) => {
                const [result] = await db.query(
                    `UPDATE tablero_horarios
                     SET horario_apertura = ?, horario_clausura = ?, activo = ?
                     WHERE negocio_id = ? AND dia = ?`,
                    [
                        reg.horario_apertura,
                        reg.horario_clausura,
                        reg.activo,
                        negocioIdNum,
                        reg.dia
                    ]
                );
                totalActualizados += result.affectedRows;
            })
        );

        if (totalActualizados === 0) {
            return res.status(404).json({
                error: "No se encontraron registros de horarios para este negocio"
            });
        }

        return res.status(200).json({
            message: "Horarios actualizados con éxito",
            dias_actualizados: totalActualizados
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

module.exports = router;