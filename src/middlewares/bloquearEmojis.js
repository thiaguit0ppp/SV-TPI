const emojiRegex =
    /(?:[\u{1F300}-\u{1F5FF}\u{1F600}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]|[\u{1F3FB}-\u{1F3FF}]|[0-9#*]\uFE0F?\u20E3)/u;

function contieneEmoji(valor, visitados = new WeakSet()) {
    if (typeof valor === "string") {
        return emojiRegex.test(valor);
    }

    if (Array.isArray(valor)) {
        return valor.some((item) => contieneEmoji(item, visitados));
    }

    if (valor !== null && typeof valor === "object") {
        if (visitados.has(valor)) {
            return false;
        }
        visitados.add(valor);
        return Object.values(valor).some((prop) => contieneEmoji(prop, visitados));
    }

    return false;
}

function bloquearEmojisEnBody(req, res, next) {
    if (req.body && contieneEmoji(req.body)) {
        return res.status(400).json({
            error: "No se permiten emojis en los datos enviados."
        });
    }
    next();
}

module.exports = { bloquearEmojisEnBody, contieneEmoji }