const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { validarUsuario } = require('../middlewares/auth');

router.get('/', async (req, res) => {
    try {
        const negocioId = req.query.negocio_id;

        if (negocioId) {
            if (Number(negocioId) <= 0) {
                return res.status(400).json({
                    error: 'El negocio_id debe ser un identificador válido'
                });
            }
            
            const negocioIdNum = Number(negocioId);
            const sql = 'SELECT * FROM ubicaciones_negocios WHERE negocio_id = ?';
            const [rows] = await db.query(sql, [negocioIdNum]);
            return res.status(200).json(rows);
        }

        const sql = 'SELECT * FROM ubicaciones_negocios';
        const [rows] = await db.query(sql);

        res.status(200).json(rows);

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/', validarUsuario([2]), async (req, res) => {
    try {
        const {
            nombre_direccion,
            provincia,
            ciudad,
            calle,
            numero,
            num_dpto,
            piso,
            referencia,
            negocio_id
        } = req.body;

        // Validar campos obligatorios
        if (
            typeof nombre_direccion !== 'string' ||
            typeof provincia !== 'string' ||
            typeof ciudad !== 'string' ||
            typeof calle !== 'string' ||
            typeof numero !== 'string'
        ) {
            return res.status(400).json({
                error: 'Los campos nombre_direccion, provincia, ciudad, calle y numero deben ser strings'
            });
        }

        // Validar campos opcionales
        if (
            (num_dpto !== undefined && num_dpto !== null && typeof num_dpto !== 'string') ||
            (piso !== undefined && piso !== null && typeof piso !== 'string') ||
            (referencia !== undefined && referencia !== null && typeof referencia !== 'string')
        ) {
            return res.status(400).json({
                error: 'Los campos num_dpto, piso y referencia deben ser strings o null'
            });
        }

        // Validar negocio_id
        if (Number(negocio_id) <= 0) {
            return res.status(400).json({
                error: 'El negocio_id debe ser un identificador válido'
            });
        }

        // Verificar que el negoci  o pertenezca al usuario
        const sqlNegocio = `
            SELECT id
            FROM negocios
            WHERE id = ? AND user_vendedor = ?
        `;

        const [negocios] = await db.query(sqlNegocio, [
            negocio_id,
            req.user.id
        ]);

        if (negocios.length === 0) {
            return res.status(404).json({
                error: 'Negocio no encontrado o no pertenece al usuario'
            });
        }

        // Crear ubicación
        const sql = `
            INSERT INTO ubicaciones_negocios
            (nombre_direccion, provincia, ciudad, calle, numero, depto, piso, referencia, negocio_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        const [result] = await db.query(sql, [
            nombre_direccion,
            provincia,
            ciudad,
            calle,
            numero,
            num_dpto ?? null,
            piso ?? null,
            referencia ?? null,
            negocio_id
        ]);

        res.status(201).json({
            message: 'Ubicación del negocio creada con éxito',
            id: result.insertId
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.put('/:id', validarUsuario([2]), async (req, res) => {
    try {
        const { id } = req.params;

        const {
            nombre_direccion,
            provincia,
            ciudad,
            calle,
            numero,
            num_dpto,
            piso,
            referencia
        } = req.body;

        // Validar ID
        if (Number(id) <= 0) {
            return res.status(400).json({
                error: 'El ID de la ubicación no es válido'
            });
        }

        // Validar campos obligatorios
        if (
            typeof nombre_direccion !== 'string' ||
            typeof provincia !== 'string' ||
            typeof ciudad !== 'string' ||
            typeof calle !== 'string' ||
            typeof numero !== 'string'
        ) {
            return res.status(400).json({
                error: 'Los campos nombre_direccion, provincia, ciudad, calle y numero deben ser strings'
            });
        }

        // Validar campos opcionales
        if (
            (num_dpto !== undefined && num_dpto !== null && typeof num_dpto !== 'string') ||
            (piso !== undefined && piso !== null && typeof piso !== 'string') ||
            (referencia !== undefined && referencia !== null && typeof referencia !== 'string')
        ) {
            return res.status(400).json({
                error: 'Los campos num_dpto, piso y referencia deben ser strings o null'
            });
        }

        // Verificar que la ubicación pertenezca a un negocio del usuario
        const sqlVerificar = `
            SELECT u.id
            FROM ubicaciones_negocios u
            INNER JOIN negocios n ON u.negocio_id = n.id
            WHERE u.id = ? AND n.user_vendedor = ?
        `;

        const [ubicaciones] = await db.query(sqlVerificar, [
            id,
            req.user.id
        ]);

        if (ubicaciones.length === 0) {
            return res.status(404).json({
                error: 'Ubicación no encontrada o no pertenece a uno de tus negocios'
            });
        }

        // Actualizar ubicación
        const sql = `
            UPDATE ubicaciones_negocios
            SET nombre_direccion = ?,
                provincia = ?,
                ciudad = ?,
                calle = ?,
                numero = ?,
                depto = ?,
                piso = ?,
                referencia = ?
            WHERE id = ?
        `;

        await db.query(sql, [
            nombre_direccion,
            provincia,
            ciudad,
            calle,
            numero,
            num_dpto ?? null,
            piso ?? null,
            referencia ?? null,
            id
        ]);

        res.status(200).json({
            message: 'Ubicación del negocio actualizada con éxito'
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;