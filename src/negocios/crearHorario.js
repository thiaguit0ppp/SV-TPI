const DIAS_VALIDOS = ["L", "MA", "MI", "J", "V", "S", "D"];

async function crearHorario(negocioId, horarios, conn) {
    let lista = horarios;

    if (typeof lista === "string") {
        try {
            lista = JSON.parse(lista);
        } catch (error) {
            return {
                ok: false,
                status: 400,
                error: "El formato de horarios no es un JSON válido"
            };
        }
    }

    if (!Array.isArray(lista) || lista.length === 0) {
        return {
            ok: false,
            status: 400,
            error: "Horarios inválidos"
        };
    }

    const filas = [];

    for (let i = 0; i < lista.length; i++) {
        const item = lista[i];

        if (!item || typeof item !== "object") {
            return {
                ok: false,
                status: 400,
                error: "Cada horario debe ser un objeto válido"
            };
        }

        const apertura = typeof item.horario_apertura === "string"
            ? item.horario_apertura.trim()
            : item.horario_apertura;
        const clausura = typeof item.horario_clausura === "string"
            ? item.horario_clausura.trim()
            : item.horario_clausura;

        if (!DIAS_VALIDOS.includes(item.dia) || !apertura || !clausura) {
            return {
                ok: false,
                status: 400,
                error: "Faltan datos o el día es inválido en horarios"
            };
        }

        const activo = item.activo ? 1 : 0;

        filas.push([
            item.dia,
            apertura,
            clausura,
            negocioId,
            activo
        ]);
    }

    const sqlHorarios = `
        INSERT INTO tablero_horarios
            (dia, horario_apertura, horario_clausura, negocio_id, activo)
        VALUES ?
    `;

    try {
        await conn.query(sqlHorarios, [filas]);
        return { ok: true };
    } catch (error) {
        console.error("Error al crear horarios del negocio:", error);
        return {
            ok: false,
            status: 500,
            error: "Error interno al guardar los horarios del negocio"
        };
    }
}

module.exports = crearHorario;