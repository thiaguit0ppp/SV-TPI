const express = require("express");
const cors = require("cors");
const fileUpload = require("express-fileupload");
const app = express();

const path = require('path'); 
const uploadsPath = path.resolve(process.cwd(), 'uploads');
app.use('/uploads', express.static(uploadsPath));

const usuariosRouter = require("./usuarios/usuariosMain");
const categoriasRouter = require("./categorias/categoriasMain");
const negociosRouter = require("./negocios/negociosMain");
const productosRouter = require("./productos/productosMain");
const resenasRouter = require("./resenas/resenasMain");
const comentariosRouter = require("./comentarios/comentariosMain");
const pedidosRouter = require("./pedidos/pedidosMain");
const tarjetasRouter = require("./tarjetas/tarjetasMain");
const horariosRouter = require("./horarios/horariosMain");
const ubicacionesNegociosRouter = require("./ubicaciones/ubicacionesNegociosMain");
const ubicacionesUsuariosRouter = require("./ubicaciones/ubicacionesUsuariosMain");

const { bloquearEmojisEnBody } =require("./middlewares/bloquearEmojis")
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(fileUpload({
  limits: { fileSize: 5 * 1024 * 1024 },
  abortOnLimit: true,
  responseOnLimit: 'El archivo es demasiado grande. El tamaño máximo permitido es de 5MB.'
}));
app.use(bloquearEmojisEnBody);

app.use(cors());

app.use("/api/usuarios", usuariosRouter);
app.use("/api/categorias", categoriasRouter);
app.use("/api/negocios", negociosRouter);
app.use("/api/productos", productosRouter);
app.use("/api/resenas", resenasRouter);
app.use("/api/comentarios", comentariosRouter);
app.use("/api/pedidos", pedidosRouter);
app.use("/api/tarjetas", tarjetasRouter);
app.use("/api/horarios", horariosRouter);
app.use("/api/ubicacionesNegocios", ubicacionesNegociosRouter);
app.use("/api/ubicacionesUsuarios", ubicacionesUsuariosRouter);

app.get("/",(req,res) =>{
    res.send("Bienvenidos a la api de KeKeYa!")
})

module.exports = app;