const router = require("express").Router();
const db = require("../config/db");

const { validarUsuario } = require("../middlewares/auth");

router.get("/", async (req, res) => {
    try {
        const pagina = Number(req.query.pagina) || 1;
        const limit = Number(req.query.limit) || 10;
        const busqueda = req.query.busqueda?.trim() || "";
        const orden = (req.query.orden || "ASC").toUpperCase();

        if (pagina <= 0 || limit <= 0) {
            return res.status(400).json({
                error: "Los parámetros pagina y limit deben ser mayores a cero"
            });
        }

        // Validar dirección de ordenamiento 
        if (!["ASC", "DESC"].includes(orden)) {
            return res.status(400).json({
                error: "La dirección debe ser ASC o DESC"
            });
        }   

        const offset = (pagina - 1) * limit;

        const condicionBusqueda = busqueda
            ? "AND nombre_cat LIKE ?"
            : "";

        const parametrosBusqueda = busqueda
            ? [`%${busqueda}%`]
            : [];

        // Consultar cantidad de categorías filtradas
        const sqlCantidad = `
            SELECT COUNT(*) AS total
            FROM categorias
            WHERE eliminado = 0
            ${condicionBusqueda}
        `;

        const [consultaCantidad] = await db.query(
            sqlCantidad,
            parametrosBusqueda
        );

        const cantidadRegistros = Number(consultaCantidad[0].total);
        const totalPaginas = Math.ceil(cantidadRegistros / limit);

        // Consultar categorías ordenadas y paginadas
        const sql = `
            SELECT nombre_cat, id
            FROM categorias
            WHERE eliminado = 0
            ${condicionBusqueda}
            ORDER BY nombre_cat ${orden}, id ASC
            LIMIT ? OFFSET ?
        `;

        const [categorias] = await db.query(sql, [
            ...parametrosBusqueda,
            limit,
            offset
        ]);

        return res.status(200).json({
            pagina,
            limit,
            cantidadRegistros,
            totalPaginas,
            offset,
            orden,
            data: categorias
        });

    } catch (error) {
        return res.status(500).json({
            error: error.message
        });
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