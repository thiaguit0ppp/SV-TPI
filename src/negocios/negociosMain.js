const router = require("express").Router();
const db = require("../config/db");
const fileUpload = require('express-fileupload');

const { validarUsuario } = require("../middlewares/auth");
const { guardarArchivo, reemplazarArchivo} = require("../gestionarImagenes/gestion");
const crearUbicacion = require("./crearUbicacion");
const crearHorario = require("./crearHorario"); 
router.use(fileUpload({
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    abortOnLimit: true,
    responseOnLimit: 'El archivo es demasiado grande. El tamaño máximo permitido es de 5MB.'
}));

router.get("/", async (req, res) => {
    try {
        console.log("se recibio una peticion")
        const limite = Number(req.query.limit);
        const userVendedor = Number(req.query.user_vendedor);

        const busqueda = req.query.busqueda?.trim() || "";
        const estado = (req.query.estado || "todos").toLowerCase();
        const ordenarPor = (req.query.ordenarPor || "nombre").toLowerCase();
        const orden = (req.query.orden || "ASC").toUpperCase();

        // Validar estado del negocio
        if (!["todos", "abierto", "cerrado"].includes(estado)) {
            return res.status(400).json({
                error: "El estado debe ser todos, abierto o cerrado"
            });
        }

        // Validar dirección de ordenamiento
        if (!["ASC", "DESC"].includes(orden)) {
            return res.status(400).json({
                error: "La dirección debe ser ASC o DESC"
            });
        }

        // Validar columna de ordenamiento permitida
        const columnasPermitidas = [
            "nombre",
            "horario_apertura",
            "horario_cierre"
        ];

        if (!columnasPermitidas.includes(ordenarPor)) {
            return res.status(400).json({
                error: "Columna de ordenamiento no permitida"
            });
        }

        const ahora = new Date();
        const diasSemana = ["D", "L", "MA", "MI", "J", "V", "S"];
        const diaActual = diasSemana[ahora.getDay()];
        const horaActual = ahora.toTimeString().slice(0, 8); // "HH:MM:SS"

        let sqlNegocios = `
            SELECT
                n.*,
                u.id AS ubicacion_id,
                u.nombre_direccion AS ubicacion_nombre_direccion,
                u.provincia AS ubicacion_provincia,
                u.ciudad AS ubicacion_ciudad,
                u.numero AS ubicacion_numero,
                u.depto AS ubicacion_depto,
                u.piso AS ubicacion_piso,
                u.referencia AS ubicacion_referencia,
                u.calle AS ubicacion_calle,
                u.barrio AS ubicacion_barrio,
                u.negocio_id AS ubicacion_negocio_id
            FROM negocios n
            LEFT JOIN ubicaciones_negocios u ON u.negocio_id = n.id
            LEFT JOIN tablero_horarios th
                ON th.negocio_id = n.id
                AND th.dia = ?
            WHERE n.eliminado = 0
        `;
        const params = [diaActual];

        if (Number.isInteger(userVendedor) && userVendedor > 0) {
            sqlNegocios += " AND n.user_vendedor = ?";
            params.push(userVendedor);
        }

        if (busqueda) {
            sqlNegocios += " AND (n.nombre LIKE ? OR n.biografia LIKE ?)";
            params.push(`%${busqueda}%`, `%${busqueda}%`);
        }

        // Filtro por estado según día actual, activo y hora actual
        if (estado === "abierto") {
            sqlNegocios += `
                AND th.activo = 1
                AND th.horario_apertura IS NOT NULL
                AND th.horario_clausura IS NOT NULL
                AND ? >= th.horario_apertura
                AND ? < th.horario_clausura
            `;
            params.push(horaActual, horaActual);
        } else if (estado === "cerrado") {
            sqlNegocios += `
                AND (
                    th.id IS NULL
                    OR th.activo = 0
                    OR th.horario_apertura IS NULL
                    OR th.horario_clausura IS NULL
                    OR NOT (? >= th.horario_apertura AND ? < th.horario_clausura)
                )
            `;
            params.push(horaActual, horaActual);
        }

        // Ordenamiento directo
        if (ordenarPor === "nombre") {
            sqlNegocios += ` ORDER BY n.nombre ${orden}, n.id ASC`;
        } else if (ordenarPor === "horario_apertura") {
            sqlNegocios += ` ORDER BY th.horario_apertura IS NULL ASC, th.horario_apertura ${orden}, n.id ASC`;
        } else if (ordenarPor === "horario_cierre") {
            sqlNegocios += ` ORDER BY th.horario_clausura IS NULL ASC, th.horario_clausura ${orden}, n.id ASC`;
        }

        if (Number.isInteger(limite) && limite > 0) {
            sqlNegocios += " LIMIT ?";
            params.push(limite);
        }

        const [filas] = await db.query(sqlNegocios, params);

        if (filas.length === 0) {
            return res.status(200).json([]);
        }

        const ids = filas.map((fila) => fila.id);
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

        const ubicacionesPorNegocio = new Map();
        for (const fila of filas) {
            if (fila.ubicacion_id !== null && fila.ubicacion_id !== undefined) {
                ubicacionesPorNegocio.set(fila.id, {
                    id: fila.ubicacion_id,
                    nombre_direccion: fila.ubicacion_nombre_direccion,
                    provincia: fila.ubicacion_provincia,
                    ciudad: fila.ubicacion_ciudad,
                    numero: fila.ubicacion_numero,
                    depto: fila.ubicacion_depto,
                    piso: fila.ubicacion_piso,
                    referencia: fila.ubicacion_referencia,
                    calle: fila.ubicacion_calle,
                    barrio: fila.ubicacion_barrio,
                    negocio_id: fila.ubicacion_negocio_id
                });
            }
        }

        const resultado = filas.map((fila) => ({
            id: fila.id,
            nombre: fila.nombre,
            imagen_url: fila.imagen_url,
            numero_contacto: fila.numero_contacto,
            biografia: fila.biografia,
            user_vendedor: fila.user_vendedor,
            created_at: fila.created_at,
            eliminado: fila.eliminado,
            horarios: horariosPorNegocio.get(fila.id) ?? [],
            ubicaciones: ubicacionesPorNegocio.get(fila.id) ?? null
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
            `SELECT
                n.*,
                u.id AS ubicacion_id,
                u.nombre_direccion AS ubicacion_nombre_direccion,
                u.provincia AS ubicacion_provincia,
                u.ciudad AS ubicacion_ciudad,
                u.numero AS ubicacion_numero,
                u.depto AS ubicacion_depto,
                u.piso AS ubicacion_piso,
                u.referencia AS ubicacion_referencia,
                u.calle AS ubicacion_calle,
                u.barrio AS ubicacion_barrio,
                u.negocio_id AS ubicacion_negocio_id
             FROM negocios n
             LEFT JOIN ubicaciones_negocios u ON u.negocio_id = n.id
             WHERE n.id = ? AND n.eliminado = 0`,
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

        const fila = negocios[0];
        let ubicacion = null;

        if (fila.ubicacion_id !== null && fila.ubicacion_id !== undefined) {
            ubicacion = {
                id: fila.ubicacion_id,
                nombre_direccion: fila.ubicacion_nombre_direccion,
                provincia: fila.ubicacion_provincia,
                ciudad: fila.ubicacion_ciudad,
                numero: fila.ubicacion_numero,
                depto: fila.ubicacion_depto,
                piso: fila.ubicacion_piso,
                referencia: fila.ubicacion_referencia,
                calle: fila.ubicacion_calle,
                barrio: fila.ubicacion_barrio,
                negocio_id: fila.ubicacion_negocio_id
            };
        }

        const negocio = {
            id: fila.id,
            nombre: fila.nombre,
            imagen_url: fila.imagen_url,
            numero_contacto: fila.numero_contacto,
            biografia: fila.biografia,
            user_vendedor: fila.user_vendedor,
            created_at: fila.created_at,
            eliminado: fila.eliminado,
            horarios: horarios,
            ubicacion: ubicacion
        };
        return res.status(200).json(negocio);
    } catch (error) {
        console.error("Error al obtener negocio por id:", error);

        return res.status(500).json({
            error: "Error interno del servidor"
        });
    }
});

router.post("/", validarUsuario([2]), async (req, res) => {
    let conn;
    let nombreArchivoGuardado = null;

    try {
        const {
            nombre,
            numero_contacto,
            biografia,
            nombre_direccion,
            provincia,
            ciudad,
            calle,
            numero,
            num_dpto,
            piso,
            referencia,
            horarios
        } = req.body;

        const img = req.files && req.files.imagen ? req.files.imagen : undefined;
        const user_vendedor = req.user && req.user.id ? req.user.id : null;

        if (!user_vendedor) {
            return res.status(401).json({
                error: "Usuario no autenticado"
            });
        }

        if (typeof nombre !== "string" || nombre.trim().length === 0) {
            return res.status(400).json({
                error: "El nombre del negocio es obligatorio"
            });
        }

        let horariosParseados = horarios;
        if (typeof horarios === "string") {
            try {
                horariosParseados = JSON.parse(horarios);
            } catch (parseError) {
                return res.status(400).json({
                    error: "El formato de horarios no es válido"
                });
            }
        }

        conn = await db.getConnection();
        await conn.beginTransaction();

        const sqlNegocio = `
            INSERT INTO negocios
                (nombre, numero_contacto, biografia, user_vendedor)
            VALUES (?, ?, ?, ?)
        `;

        const [resultNegocio] = await conn.query(sqlNegocio, [
            nombre.trim(),
            numero_contacto ? String(numero_contacto).trim() : null,
            biografia ? String(biografia).trim() : null,
            user_vendedor
        ]);

        const negocioId = resultNegocio.insertId;

        const resultadoUbicacion = await crearUbicacion({
            nombre_direccion,
            provincia,
            ciudad,
            calle,
            numero,
            num_dpto,
            piso,
            referencia,
            negocio_id: negocioId,
        }, conn);

        if (!resultadoUbicacion.ok) {
            await conn.rollback();
            return res.status(resultadoUbicacion.status || 400).json({
                error: resultadoUbicacion.error
            });
        }

        const resultadoHorarios = await crearHorario(negocioId, horariosParseados, conn);

        if (!resultadoHorarios.ok) {
            await conn.rollback();
            return res.status(resultadoHorarios.status || 400).json({
                error: resultadoHorarios.error
            });
        }

        let urlImagen = null;
        if (img) {
            nombreArchivoGuardado = await guardarArchivo(img, negocioId, "negocios");
            urlImagen = "/uploads/negocios/" + nombreArchivoGuardado;

            const actualizarImagenSql = "UPDATE negocios SET imagen_url = ? WHERE id = ?";
            await conn.query(actualizarImagenSql, [urlImagen, negocioId]);
        }

        await conn.commit();

        return res.status(201).json({
            message: "Negocio creado con éxito",
            id: negocioId,
            ubicacionId: resultadoUbicacion.id,
            imagenUrl: urlImagen
        });
    } catch (error) {
        if (conn) {
            try {
                await conn.rollback();
            } catch (rollbackError) {
                console.error("Error al hacer rollback:", rollbackError);
            }
        }

        if (nombreArchivoGuardado) {
            try {
                await eliminarArchivo(nombreArchivoGuardado, "negocios");
            } catch (cleanupError) {
                console.error("Error al limpiar archivo tras fallo:", cleanupError);
            }
        }

        console.error("Error en POST /negocios:", error);
        const statusCode = error.statusCode || 500;
        const mensaje = statusCode < 500 && error.message
            ? error.message
            : "Error interno al crear el negocio";

        return res.status(statusCode).json({ error: mensaje });
    } finally {
        if (conn) {
            conn.release();
        }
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