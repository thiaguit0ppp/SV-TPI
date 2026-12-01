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

const reemplazarArchivo = async (imgNueva, imgAnterior, id, carpeta) => {
    // Guardar primero la imagen nueva
    const nombreNuevo = await guardarArchivo(imgNueva, id, carpeta);

    // Si existe una imagen anterior, eliminarla
    if (imgAnterior) {
        const nombreAnterior = path.basename(imgAnterior);
        
        const rutaAnterior = path.join(
            process.cwd(),
            'uploads',
            carpeta,
            nombreAnterior
        );

        try {
            await fs.unlink(rutaAnterior);
        } catch (error) {
            throw new Error(`Error al eliminar la imagen anterior: ${error.message}`);
        }
    }

    return nombreNuevo;
};

module.exports = { guardarArchivo, reemplazarArchivo };