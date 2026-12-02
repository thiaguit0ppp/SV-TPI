const db = require("../config/db");

const DIAS_SEMANA = {
    0: "D",
    1: "L",
    2: "MA",
    3: "MI",
    4: "J",
    5: "V",
    6: "S"
};

function formatearHoraActual(fecha = new Date()) {
    const horas = String(fecha.getHours()).padStart(2, "0"); // Indico que tiene que tener 2 digitos, si no tiene relleno con 0 a la izquierda
    const minutos = String(fecha.getMinutes()).padStart(2, "0");
    const segundos = String(fecha.getSeconds()).padStart(2, "0");
    return `${horas}:${minutos}:${segundos}`;
}

async function negocioEstaAbierto(negocioId) {
    try {
        if (!negocioId || Number(negocioId) <= 0) {
            return {
                abierto: false,
                mensaje: "El ID del negocio no es válido"
            };
        }

        const [negocios] = await db.query(
            "SELECT id FROM negocios WHERE id = ? AND eliminado = 0",
            [negocioId]
        );

        if (negocios.length === 0) {
            return {
                abierto: false,
                mensaje: "El negocio no existe"
            };
        }

        const ahora = new Date();
        const diaActual = DIAS_SEMANA[ahora.getDay()];
        const horaActual = formatearHoraActual(ahora);

        const [horarios] = await db.query(
            `SELECT horario_apertura, horario_clausura
             FROM tablero_horarios
             WHERE negocio_id = ?
               AND dia = ?
               AND activo = 1
               AND horario_apertura IS NOT NULL
               AND horario_clausura IS NOT NULL
             LIMIT 1`,
            [negocioId, diaActual]
        );

        if (horarios.length === 0) {
            return {
                abierto: false,
                mensaje: "El negocio está cerrado hoy"
            };
        }

        const { horario_apertura, horario_clausura } = horarios[0];
        const estaEnHorario = horaActual >= horario_apertura && horaActual <= horario_clausura;

        if (!estaEnHorario) {
            return {
                abierto: false,
                mensaje: "El negocio está cerrado en este horario"
            };
        }

        return {
            abierto: true,
            mensaje: "El negocio está abierto"
        };
    } catch (error) {
        throw error;
    }
}

module.exports = { negocioEstaAbierto };