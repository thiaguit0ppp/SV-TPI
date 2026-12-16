const router = require("express").Router();
const db = require("../config/db");
const fileUpload = require('express-fileupload');

const { validarCredenciales, hashPassword } = require("./login");
const { generarToken, validarUsuario } = require("../middlewares/auth");
const { guardarArchivo, reemplazarArchivo } = require("../gestionarImagenes/gestion");
const {
    verificarNegocioDeVendedor,
    verificarUsuarioActivoPorEmail,
    verificarVinculacionExistente,
    verificarSolicitudPendiente,
    verificarVinculacionAceptada
} = require("../validaciones/validaciones");

router.use(fileUpload({
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    abortOnLimit: true,
    responseOnLimit: 'El archivo es demasiado grande. El tamaño máximo permitido es de 5MB.'
}));

router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await validarCredenciales(email, password);
        const token = generarToken({ id: user.id, email: user.email, rol_id: user.rol_id });
        res.status(200).json({ user, token });
    } catch (error) {
        res.status(401).json({ error: error.message })
    }
});

//Obtener todos los usuarios (admin)
router.get("/", validarUsuario([1]), async (req, res) => {
    try {
        const pagina = Number(req.query.pagina) || 1;
        const limit = Number(req.query.limit) || 10;

        const busqueda = req.query.busqueda?.trim() || "";

        const fechaDesde = req.query.fechaDesde || "";
        const fechaHasta = req.query.fechaHasta || "";

        const estado = req.query.estado ?? "todos";
        const rol_id = Number(req.query.rol_id);

        const ordenarPor = (req.query.ordenarPor || "nombre").toLowerCase();
        const orden = (req.query.orden || "ASC").toUpperCase();

        // Validar rol obligatorio
        if (!["2", "3", "4"].includes(req.query.rol_id)) {
            return res.status(400).json({
                error: "El rol_id es obligatorio y debe ser 2, 3 o 4"
            });
        }

        // Validar paginación
        if (
            !Number.isInteger(pagina) ||
            !Number.isInteger(limit) ||
            pagina <= 0 ||
            limit <= 0
        ) {
            return res.status(400).json({
                error: "Los parámetros pagina y limit deben ser enteros mayores a cero"
            });
        }

        // Validar dirección de ordenamiento
        if (!["ASC", "DESC"].includes(orden)) {
            return res.status(400).json({
                error: "La dirección debe ser ASC o DESC"
            });
        }

        // Validar columna de ordenamiento
        const columnasPermitidas = [
            "nombre",
            "apellido",
            "email",
            "dni",
            "created_at",
            "eliminado"
        ];

        if (!columnasPermitidas.includes(ordenarPor)) {
            return res.status(400).json({
                error: "Columna de ordenamiento no permitida"
            });
        }

        // Validar estado
        if (!["0", "1", "todos"].includes(String(estado))) {
            return res.status(400).json({
                error: "El estado debe ser 0, 1 o todos"
            });
        }

        const offset = (pagina - 1) * limit;

        // Construcción dinámica de filtros
        const condiciones = ["rol_id = ?"];
        const parametros = [rol_id];

        // Búsqueda por nombre, apellido, email o DNI
        if (busqueda) {
            condiciones.push(`
                (
                    nombre LIKE ?
                    OR apellido LIKE ?
                    OR CONCAT(nombre, ' ', apellido) LIKE ?
                    OR email LIKE ?
                    OR dni LIKE ?
                )
            `);

            parametros.push(
                `%${busqueda}%`,
                `%${busqueda}%`,
                `%${busqueda}%`,
                `%${busqueda}%`,
                `%${busqueda}%`
            );
        }

        // Filtro por fecha de registro
        if (fechaDesde) {
            condiciones.push("created_at >= ?");
            parametros.push(fechaDesde);
        }

        if (fechaHasta) {
            condiciones.push("created_at < DATE_ADD(?, INTERVAL 1 DAY)");
            parametros.push(fechaHasta);
        }

        // Filtro por estado de eliminación
        if (estado !== "todos") {
            condiciones.push("eliminado = ?");
            parametros.push(Number(estado));
        }

        const where = `WHERE ${condiciones.join(" AND ")}`;

        // Consultar cantidad de usuarios filtrados
        const sqlCantidad = `
            SELECT COUNT(*) AS total
            FROM usuarios
            ${where}
        `;

        const [consultaCantidad] = await db.query(
            sqlCantidad,
            parametros
        );

        const cantidadRegistros = Number(consultaCantidad[0].total);
        const totalPaginas = Math.ceil(cantidadRegistros / limit);

        // Consultar usuarios paginados y ordenados
        const sql = `
            SELECT
                id,
                nombre,
                apellido,
                email,
                dni,
                rol_id,
                imagen_url,
                eliminado,
                created_at
            FROM usuarios
            ${where}
            ORDER BY ${ordenarPor} ${orden}, id ASC
            LIMIT ? OFFSET ?
        `;

        const [usuarios] = await db.query(sql, [
            ...parametros,
            limit,
            offset
        ]);

        return res.status(200).json({
            pagina,
            limit,
            cantidadRegistros,
            totalPaginas,
            offset,
            busqueda,
            fechaDesde,
            fechaHasta,
            estado,
            rol_id,
            ordenarPor,
            orden,
            data: usuarios
        });

    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.get("/empleados/solicitudes", validarUsuario([3]), async (req, res) => {
    try {
        const id = req.user.id;

        // Obtener solicitudes (pendientes, aceptadas y rechazadas) del empleado
        const sql = `
            SELECT
                en.id AS id_solicitud,
                en.estado,
                en.created_at,
                n.id AS id_negocio,
                n.nombre AS nombre_negocio,
                n.imagen_url,
                n.numero_contacto,
                n.biografia,
                u.nombre AS nombre_vendedor,
                u.apellido AS apellido_vendedor
            FROM empleados_negocios en
            INNER JOIN negocios n ON en.negocio_id = n.id
            LEFT JOIN usuarios u ON n.user_vendedor = u.id
            WHERE en.usuario_id = ?
              AND en.estado IN ('pendiente', 'aceptada', 'rechazada', 'expulsada')
              AND n.eliminado = 0
            ORDER BY en.created_at DESC
        `;

        const [rows] = await db.query(sql, [id]);
        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.get("/empleados/solicitudes/:id_negocio", validarUsuario([2]), async (req, res) => {
    try {
        const id_negocio = Number(req.params.id_negocio);

        if (!Number.isInteger(id_negocio) || id_negocio <= 0) {
            return res.status(400).json({
                error: "El id del negocio debe ser un entero positivo"
            });
        }

        const negocioCheck = await verificarNegocioDeVendedor(id_negocio, req.user.id);
        if (!negocioCheck.ok) {
            return res.status(negocioCheck.status).json({ error: negocioCheck.error });
        }

        // Obtener todas las solicitudes enviadas por el vendedor para este negocio
        const sql = `
            SELECT
                en.id AS id_solicitud,
                en.estado,
                en.created_at,
                u.id AS id_empleado,
                u.nombre,
                u.apellido,
                u.email,
                u.imagen_url
            FROM empleados_negocios en
            INNER JOIN usuarios u ON en.usuario_id = u.id
            WHERE en.negocio_id = ?
              AND en.estado IN ('pendiente', 'aceptada', 'rechazada', 'expulsada')
              AND u.eliminado = 0
              AND u.rol_id = 3
            ORDER BY en.created_at DESC
        `;

        const [solicitudes] = await db.query(sql, [id_negocio]);
        return res.status(200).json(solicitudes);
    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.get("/empleados/:id_negocio", validarUsuario([2]), async (req, res) => {
    try {
        const id_negocio = Number(req.params.id_negocio);

        if (!Number.isInteger(id_negocio) || id_negocio <= 0) {
            return res.status(400).json({
                error: "El id del negocio debe ser un entero positivo"
            });
        }

        const negocioCheck = await verificarNegocioDeVendedor(id_negocio, req.user.id);
        if (!negocioCheck.ok) {
            return res.status(negocioCheck.status).json({ error: negocioCheck.error });
        }

        const pagina = Math.max(1, Number(req.query.pagina) || 1);
        const limit = Math.max(1, Number(req.query.limit) || 6);
        const offset = (pagina - 1) * limit;

        const sqlCount = `
            SELECT COUNT(*) AS total
            FROM empleados_negocios en
            INNER JOIN usuarios u ON en.usuario_id = u.id
            WHERE en.negocio_id = ?
              AND en.estado = 'aceptada'
              AND u.eliminado = 0
              AND u.rol_id = 3
        `;
        const [[{ total }]] = await db.query(sqlCount, [id_negocio]);

        const sql = `
            SELECT
                u.id,
                u.nombre,
                u.apellido,
                u.email,
                u.imagen_url,
                en.estado,
                en.created_at
            FROM empleados_negocios en
            INNER JOIN usuarios u ON en.usuario_id = u.id
            WHERE en.negocio_id = ?
              AND en.estado = 'aceptada'
              AND u.eliminado = 0
              AND u.rol_id = 3
            ORDER BY u.nombre ASC, u.apellido ASC
            LIMIT ? OFFSET ?
        `;

        const [empleados] = await db.query(sql, [id_negocio, limit, offset]);
        return res.status(200).json({
            empleados,
            total,
            pagina,
            totalPaginas: Math.max(1, Math.ceil(total / limit))
        });
    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

//Crear usuario
router.post("/", async (req, res) => {
    try {
        const {
            nombre, apellido, dni, email,
            fecha_nacimiento, password, rol_id
        } = req.body;

        const img = req.files?.imagen;

        if (!nombre || !apellido || !dni || !email ||
            !fecha_nacimiento || !password || !rol_id) {
            return res.status(400).json({
                error: "Todos los campos son obligatorios."
            });
        }

        if (String(nombre).trim() === "" ||
            String(apellido).trim() === "") {
            return res.status(400).json({
                error: "El nombre y el apellido no pueden estar vacíos."
            });
        }

        const dniLimpio = String(dni).trim();
        if (!/^\d+$/.test(dniLimpio) || dniLimpio.length < 8) {
            return res.status(400).json({
                error: "El DNI debe ser numérico y tener al menos 8 caracteres."
            });
        }

        if (String(password).length < 5) {
            return res.status(400).json({
                error: "La contraseña debe tener al menos 5 caracteres."
            });
        }

        const fecha = new Date(fecha_nacimiento);
        if (Number.isNaN(fecha.getTime()) || fecha > new Date()) {
            return res.status(400).json({
                error: "La fecha de nacimiento no es válida."
            });
        }

        // Validar roles permitidos
        const rolIdNum = Number(rol_id);

        if (![2, 3, 4].includes(rolIdNum)) {
            return res.status(400).json({
                error: "El rol_id debe ser 2, 3 o 4."
            });
        }

        const hashedPassword = await hashPassword(password);

        let sql;
        let parametros;

        // Los roles 2 y 3 se crean desactivados
        if ([2, 3].includes(rolIdNum)) {
            sql = `
                INSERT INTO usuarios (
                    nombre, apellido, dni, email,
                    fecha_nacimiento, password_hash,
                    rol_id, eliminado
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `;

            parametros = [
                String(nombre).trim(),
                String(apellido).trim(),
                dniLimpio,
                String(email).trim().toLowerCase(),
                fecha_nacimiento,
                hashedPassword,
                rolIdNum,
                1
            ];

        } else {
            // El rol 4 utiliza el valor predeterminado de eliminado
            sql = `
                INSERT INTO usuarios (
                    nombre, apellido, dni, email,
                    fecha_nacimiento, password_hash, rol_id
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `;

            parametros = [
                String(nombre).trim(),
                String(apellido).trim(),
                dniLimpio,
                String(email).trim().toLowerCase(),
                fecha_nacimiento,
                hashedPassword,
                rolIdNum
            ];
        }

        const [rows] = await db.query(sql, parametros);

        if (img) {
            try {
                const nombreArchivo = await guardarArchivo(
                    img, rows.insertId, 'usuarios'
                );

                const urlImagen = `/uploads/usuarios/${nombreArchivo}`;

                await db.query(
                    "UPDATE usuarios SET imagen_url = ? WHERE id = ?",
                    [urlImagen, rows.insertId]
                );

            } catch (error) {
                return res.status(500).json({
                    error: error.message
                });
            }
        }

        return res.status(201).json({
            message: "Usuario creado con éxito",
            id: rows.insertId
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                error: "Ya existe un usuario con ese email o DNI."
            });
        }

        return res.status(500).json({
            error: error.message
        });
    }
});

router.post("/empleados/solicitud", validarUsuario([2]), async (req, res) => {
    try {
        const { email, id_negocio } = req.body;

        // Validar datos obligatorios
        if (!email || !id_negocio) {
            return res.status(400).json({
                error: "El email y el id del negocio son obligatorios"
            });
        }

        // Verificar que el negocio pertenezca al vendedor autenticado
        const negocioCheck = await verificarNegocioDeVendedor(id_negocio, req.user.id);
        if (!negocioCheck.ok) {
            return res.status(negocioCheck.status).json({ error: negocioCheck.error });
        }

        // Buscar al empleado por email
        const usuarioCheck = await verificarUsuarioActivoPorEmail(email, 3);
        if (!usuarioCheck.ok) {
            return res.status(usuarioCheck.status).json({ error: usuarioCheck.error });
        }

        const id_empleado = usuarioCheck.usuario.id;

        // Comprobar si ya existe una vinculación
        const vinculacionCheck = await verificarVinculacionExistente(id_empleado, id_negocio);
        if (!vinculacionCheck.ok) {
            return res.status(vinculacionCheck.status).json({
                error: vinculacionCheck.error,
                estado: vinculacionCheck.estado
            });
        }

        // Crear solicitud de vinculación
        await db.query(
            `INSERT INTO empleados_negocios (usuario_id, negocio_id, estado)
             VALUES (?, ?, 'pendiente')`,
            [id_empleado, id_negocio]
        );

        return res.status(200).json({
            message: "Solicitud enviada correctamente"
        });

    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

// Edita nombre, apellido, fecha de nacimiento e imagen del usuario autenticado
router.put("/", validarUsuario([2, 3, 4]), async (req, res) => {
    try {
        const id = req.user.id;
        const { nombre, apellido, fecha_nacimiento } = req.body;
        const img = req.files?.imagen;

        // Verifica que lleguen los datos obligatorios
        if (!nombre || !apellido || !fecha_nacimiento) {
            return res.status(400).json({
                error: "Nombre, apellido y fecha de nacimiento son obligatorios."
            });
        }

        // Valida que nombre y apellido no sean solo espacios
        if (String(nombre).trim() === "" || String(apellido).trim() === "") {
            return res.status(400).json({
                error: "El nombre y el apellido no pueden estar vacíos."
            });
        }

        // Valida que la fecha de nacimiento sea valida y no sea futura
        const fecha = new Date(fecha_nacimiento);
        if (Number.isNaN(fecha.getTime()) || fecha > new Date()) {
            return res.status(400).json({
                error: "La fecha de nacimiento no es válida."
            });
        }

        // Si se subio una imagen nueva, reemplaza la anterior en el servidor
        if (img) {
            const [usuarios] = await db.query(
                "SELECT imagen_url FROM usuarios WHERE id = ? AND eliminado = 0",
                [id]
            );

            if (usuarios.length === 0) {
                return res.status(404).json({ error: "No se encontró el usuario." });
            }

            const nombreArchivo = await reemplazarArchivo(
                img,
                usuarios[0]?.imagen_url,
                id,
                "usuarios"
            );

            const imagen_url = `/uploads/usuarios/${nombreArchivo}`;

            await db.query(
                `UPDATE usuarios
                 SET nombre = ?, apellido = ?, fecha_nacimiento = ?, imagen_url = ?
                 WHERE id = ? AND eliminado = 0`,
                [String(nombre).trim(), String(apellido).trim(), fecha_nacimiento, imagen_url, id]
            );

            return res.status(200).json({
                message: "Usuario actualizado con éxito",
                imagen_url
            });
        }

        // Si no se envio imagen nueva, actualiza solo los datos de texto
        await db.query(
            `UPDATE usuarios
             SET nombre = ?, apellido = ?, fecha_nacimiento = ?
             WHERE id = ? AND eliminado = 0`,
            [String(nombre).trim(), String(apellido).trim(), fecha_nacimiento, id]
        );

        return res.status(200).json({
            message: "Usuario actualizado con éxito"
        });

    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

router.put("/estado/:id", validarUsuario([1]), async (req, res) => {
    try {
        const idAdmin = req.user.id;
        const idUsuario = Number(req.params.id);
        const { eliminado } = req.body;

        // Validar ID
        if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
            return res.status(400).json({
                error: "ID de usuario inválido"
            });
        }

        // Evitar que el administrador se elimine a sí mismo
        if (idAdmin === idUsuario && eliminado === true) {
            return res.status(403).json({
                error: "No puedes desactivar tu propia cuenta"
            });
        }

        // Validar estado
        if (typeof eliminado !== "boolean") {
            return res.status(400).json({
                error: "El estado debe ser un valor booleano"
            });
        }

        const [resultado] = await db.query(
            "UPDATE usuarios SET eliminado = ? WHERE id = ?",
            [eliminado, idUsuario]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({
                error: "Usuario no encontrado"
            });
        }

        return res.status(200).json({
            message: "Estado del usuario actualizado con éxito",
            eliminado
        });

    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});

router.put("/empleados/respuesta", validarUsuario([3]), async (req, res) => {
    try {
        const id_empleado = req.user.id;
        const { id_negocio, respuesta } = req.body;
        const respuestasValidas = ["aceptada", "rechazada"];

        // Validar datos obligatorios
        if (!id_negocio) {
            return res.status(400).json({
                error: "El id del negocio es obligatorio"
            });
        }

        if (!respuesta) {
            return res.status(400).json({
                error: "La respuesta es obligatoria"
            });
        }

        if (!respuestasValidas.includes(respuesta)) {
            return res.status(400).json({
                error: "Respuesta no valida"
            });
        }

        // Buscar la solicitud pendiente
        const solicitudCheck = await verificarSolicitudPendiente(id_empleado, id_negocio);
        if (!solicitudCheck.ok) {
            return res.status(solicitudCheck.status).json({ error: solicitudCheck.error });
        }

        // Actualizar solicitud
        await db.query(
            `UPDATE empleados_negocios
             SET estado = ?
             WHERE id = ?`,
            [respuesta, solicitudCheck.solicitud.id]
        );

        const message = respuesta === "aceptada"
            ? "Te has vinculado correctamente al negocio"
            : "Has rechazado la solicitud correctamente";

        return res.status(200).json({
            message
        });

    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});


router.put("/empleados/desvincular", validarUsuario([2]), async (req, res) => {
    try {
        const { email, id_negocio } = req.body;

        // Validar datos obligatorios
        if (!email || !id_negocio) {
            return res.status(400).json({
                error: "El email y el id del negocio son obligatorios"
            });
        }

        // Verificar que el negocio pertenezca al vendedor autenticado
        const negocioCheck = await verificarNegocioDeVendedor(id_negocio, req.user.id);
        if (!negocioCheck.ok) {
            return res.status(negocioCheck.status).json({ error: negocioCheck.error });
        }

        // Buscar al empleado por email
        const usuarioCheck = await verificarUsuarioActivoPorEmail(email, 3);
        if (!usuarioCheck.ok) {
            return res.status(usuarioCheck.status).json({ error: usuarioCheck.error });
        }

        const id_empleado = usuarioCheck.usuario.id;

        // Verificar que exista una vinculación aceptada
        const vinculacionCheck = await verificarVinculacionAceptada(id_empleado, id_negocio);
        if (!vinculacionCheck.ok) {
            return res.status(vinculacionCheck.status).json({ error: vinculacionCheck.error });
        }

        // Desvincular al empleado
        await db.query(
            `UPDATE empleados_negocios
            SET estado = 'expulsada'
            WHERE usuario_id = ?
            AND negocio_id = ?
            AND estado = 'aceptada'`,
            [id_empleado, id_negocio]
        );

        return res.status(200).json({
            message: "Empleado desvinculado correctamente del negocio"
        });

    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
    }
});


router.delete("/:id", validarUsuario([1]), async (req, res) => {
    try {
        const { id } = req.params;
        const sql = "UPDATE usuarios SET eliminado = 1 WHERE id = ?";

        if (!id || Number(id) <= 0) {
            return res.status(400).json({
                error: "Id requerido o invalido"
            });
        }

        await db.query(sql, [id]);
        res.status(200).json({ message: "Usuario eliminado con éxito" });
    } catch (error) {
        res.status(500).json({ error: error.message })
    }
});

module.exports = router;