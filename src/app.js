const express = require("express");
const cors = require("cors");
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

app.use(express.json());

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