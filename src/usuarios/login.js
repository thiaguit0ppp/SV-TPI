const db = require("../config/db");
const bcrypt = require("bcrypt");

async function validarCredenciales(email, password) {
    const sql = `
        SELECT
            id,
            nombre,
            apellido,
            email,
            fecha_nacimiento,
            password_hash,
            rol_id,
            imagen_url,
            eliminado,
            created_at,
            dni
        FROM usuarios
        WHERE email = ?
        LIMIT 1
    `;

    const [rows] = await db.query(sql, [email]);

    if (rows.length === 0 || Boolean(rows[0].eliminado)) {
        throw new Error('Este email no existe');
    }

    const { password_hash, eliminado, ...usuarioSeguro } = rows[0];

    const passwordValida = await bcrypt.compare(password, password_hash);
    if (!passwordValida) {
        throw new Error('Contraseña incorrecta');
    }

    return usuarioSeguro;
}

async function hashPassword(password) {
    const saltRounds = 10;
    try {
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        return hashedPassword;
    } catch (error) {
        throw new Error("Error al hashear la contraseña");
    }
}

module.exports = { validarCredenciales, hashPassword };