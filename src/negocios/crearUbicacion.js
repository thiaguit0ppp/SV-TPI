async function crearUbicacion({
    nombre_direccion,
    provincia,
    ciudad,
    calle,
    numero,
    num_dpto,
    piso,
    referencia,
    negocio_id,
}, conn) {
    const ejecutor = conn;

    // Validar campos obligatorios de texto
    if (
        typeof nombre_direccion !== "string" || nombre_direccion.trim().length === 0 ||
        typeof provincia !== "string" || provincia.trim().length === 0 ||
        typeof ciudad !== "string" || ciudad.trim().length === 0 ||
        typeof calle !== "string" || calle.trim().length === 0
    ) {
        return {
            ok: false,
            status: 400,
            error: "Los campos nombre_direccion, provincia, ciudad y calle son obligatorios y deben ser strings"
        };
    }

    // Validar numero (acepta string no vacío o número válido)
    const numeroEsValido =
        (typeof numero === "string" && numero.trim().length > 0) ||
        (typeof numero === "number" && Number.isFinite(numero));

    if (!numeroEsValido) {
        return {
            ok: false,
            status: 400,
            error: "El campo numero es obligatorio y debe ser un string o número válido"
        };
    }

    // Validar campos opcionales
    if (
        (num_dpto !== undefined && num_dpto !== null && typeof num_dpto !== "string") ||
        (piso !== undefined && piso !== null && typeof piso !== "string") ||
        (referencia !== undefined && referencia !== null && typeof referencia !== "string")
    ) {
        return {
            ok: false,
            status: 400,
            error: "Los campos num_dpto, piso y referencia deben ser strings o null"
        };
    }

    // Validar negocio_id
    const idNegocio = Number(negocio_id);
    if (
        negocio_id === undefined ||
        negocio_id === null ||
        typeof negocio_id === "boolean" ||
        negocio_id === "" ||
        !Number.isInteger(idNegocio) ||
        idNegocio <= 0
    ) {
        return {
            ok: false,
            status: 400,
            error: "El negocio_id debe ser un identificador válido"
        };
    }

    const sql = `
        INSERT INTO ubicaciones_negocios
        (nombre_direccion, provincia, ciudad, calle, numero, depto, piso, referencia, negocio_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const deptoValor = num_dpto !== undefined && num_dpto !== null && num_dpto.trim().length > 0
        ? num_dpto.trim()
        : null;
    const pisoValor = piso !== undefined && piso !== null && piso.trim().length > 0
        ? piso.trim()
        : null;
    const referenciaValor = referencia !== undefined && referencia !== null && referencia.trim().length > 0
        ? referencia.trim()
        : null;

    try {
        const [result] = await ejecutor.query(sql, [
            nombre_direccion.trim(),
            provincia.trim(),
            ciudad.trim(),
            calle.trim(),
            String(numero).trim(),
            deptoValor,
            pisoValor,
            referenciaValor,
            idNegocio
        ]);

        return {
            ok: true,
            status: 201,
            message: "Ubicación del negocio creada con éxito",
            id: result.insertId
        };
    } catch (error) {
        console.error("Error al crear ubicación del negocio:", error);
        return {
            ok: false,
            status: 500,
            error: "Error interno al guardar la ubicación del negocio"
        };
    }
}

module.exports = crearUbicacion