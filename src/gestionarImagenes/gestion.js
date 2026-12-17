const path = require('path');
const fs = require('fs/promises');

const ENTIDADES_PERMITIDAS = ['negocios', 'productos', 'resenas', 'usuarios'];
const EXTENSIONES_IMAGEN = ['.jpg', '.jpeg', '.png', '.webp'];

function moverArchivo(archivo, rutaGuardado) {
    return new Promise((resolve, reject) => {
        archivo.mv(rutaGuardado, (error) => {
            if (error) return reject(error);
            resolve();
        });
    });
}

function validarArchivoImagen(archivo) {
    if (!archivo) {
        const error = new Error('No se recibió ningún archivo.');
        error.statusCode = 400;
        throw error;
    }

    if (archivo.truncated) {
        const error = new Error('El archivo supera el tamaño máximo permitido de 5MB.');
        error.statusCode = 413;
        throw error;
    }

    const extension = path.extname(archivo.name || '').toLowerCase();
    if (!EXTENSIONES_IMAGEN.includes(extension)) {
        const error = new Error('Formato no permitido. Solo se aceptan imágenes (.jpg, .jpeg, .png, .webp).');
        error.statusCode = 400;
        throw error;
    }

    return extension;
}

async function guardarArchivo(archivo, id, entidad) {
    if (!id) {
        throw new Error('El ID es obligatorio.');
    }

    if (!entidad || !ENTIDADES_PERMITIDAS.includes(entidad)) {
        throw new Error('Entidad no válida.');
    }

    const extension = validarArchivoImagen(archivo);

    const timestamp = Date.now();
    const nombreArchivo = `${entidad}-${id}-${timestamp}${extension}`;
    const rutaGuardado = path.join(__dirname, '..', '..', 'uploads', entidad, nombreArchivo);

    await moverArchivo(archivo, rutaGuardado);

    return nombreArchivo;
}

async function eliminarArchivo(archivoOUrl, entidad) {
    if (!archivoOUrl) return;

    if (!entidad || !ENTIDADES_PERMITIDAS.includes(entidad)) {
        throw new Error('Entidad no válida.');
    }

    const nombreArchivo = path.basename(archivoOUrl);
    const rutaArchivo = path.join(__dirname, '..', '..', 'uploads', entidad, nombreArchivo);

    try {
        await fs.unlink(rutaArchivo);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw new Error(`Error al eliminar el archivo: ${error.message}`);
        }
    }
}

const reemplazarArchivo = async (imgNueva, imgAnterior, id, carpeta) => {
    const nombreNuevo = await guardarArchivo(imgNueva, id, carpeta);

    if (imgAnterior) {
        try {
            await eliminarArchivo(imgAnterior, carpeta);
        } catch (error) {
            throw new Error(`Error al eliminar la imagen anterior: ${error.message}`);
        }
    }

    return nombreNuevo;
};

module.exports = { guardarArchivo, eliminarArchivo, reemplazarArchivo };