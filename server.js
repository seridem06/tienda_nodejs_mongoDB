const express = require("express");
const mongoose = require("mongoose");
const path = require("path");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ─── CONEXIÓN ────────────────────────────────────────────────────────────────
mongoose
  .connect("mongodb://127.0.0.1:27017/tienda")
  .then(() => console.log("✅ Conectado a MongoDB – tienda"))
  .catch((err) => console.error("❌ Error de conexión:", err));

// ─── ESQUEMAS ────────────────────────────────────────────────────────────────
const clienteSchema = new mongoose.Schema({
  nombre: { type: String, required: true },
  correo: { type: String, required: true, unique: true },
  ciudad: { type: String, required: true },
  edad:   { type: Number, required: true },
});

const productoSchema = new mongoose.Schema({
  nombre: { type: String, required: true },
  precio: { type: Number, required: true },
  stock:  { type: Number, required: true },
});

const pedidoSchema = new mongoose.Schema({
  fecha:     { type: Date, default: Date.now },
  idCliente: { type: mongoose.Schema.Types.ObjectId, ref: "Cliente", required: true },
  productos: [
    {
      idProducto: { type: mongoose.Schema.Types.ObjectId, ref: "Producto", required: true },
      cantidad:   { type: Number, required: true, min: 1 },
    },
  ],
});

const Cliente  = mongoose.model("Cliente",  clienteSchema);
const Producto = mongoose.model("Producto", productoSchema);
const Pedido   = mongoose.model("Pedido",   pedidoSchema);

// ─── SEED ────────────────────────────────────────────────────────────────────
app.post("/api/seed", async (req, res) => {
  try {
    await Cliente.deleteMany({});
    await Producto.deleteMany({});
    await Pedido.deleteMany({});

    const clientes = await Cliente.insertMany([
      { nombre: "Ana Quispe",    correo: "ana@mail.com",    ciudad: "Lima",     edad: 28 },
      { nombre: "Carlos Díaz",  correo: "carlos@mail.com", ciudad: "Arequipa", edad: 34 },
      { nombre: "Lucía Flores", correo: "lucia@mail.com",  ciudad: "Cusco",    edad: 22 },
      { nombre: "Pedro Ramos",  correo: "pedro@mail.com",  ciudad: "Arequipa", edad: 41 },
      { nombre: "Sofía Torres", correo: "sofia@mail.com",  ciudad: "Lima",     edad: 29 },
    ]);

    const productos = await Producto.insertMany([
      { nombre: "Laptop HP",       precio: 2800, stock: 10 },
      { nombre: "Mouse Inalámbrico", precio: 45, stock: 3  },
      { nombre: "Teclado Mecánico", precio: 180, stock: 7  },
      { nombre: "Monitor 24\"",    precio: 650,  stock: 4  },
      { nombre: "Audífonos BT",    precio: 120,  stock: 2  },
    ]);

    await Pedido.insertMany([
      {
        idCliente: clientes[0]._id,
        productos: [
          { idProducto: productos[0]._id, cantidad: 1 },
          { idProducto: productos[2]._id, cantidad: 2 },
        ],
      },
      {
        idCliente: clientes[0]._id,
        productos: [
          { idProducto: productos[3]._id, cantidad: 1 },
          { idProducto: productos[4]._id, cantidad: 1 },
        ],
      },
      {
        idCliente: clientes[1]._id,
        productos: [
          { idProducto: productos[1]._id, cantidad: 3 },
          { idProducto: productos[4]._id, cantidad: 1 },
        ],
      },
    ]);

    res.json({ ok: true, mensaje: "Datos de prueba insertados correctamente." });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── CLIENTES ────────────────────────────────────────────────────────────────
app.get("/api/clientes", async (req, res) => {
  try {
    const clientes = await Cliente.find().lean();
    res.json(clientes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/clientes", async (req, res) => {
  try {
    const cliente = await Cliente.create(req.body);
    res.json({ ok: true, cliente });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// ─── PRODUCTOS ───────────────────────────────────────────────────────────────
app.get("/api/productos", async (req, res) => {
  try {
    const productos = await Producto.find().lean();
    res.json(productos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/productos", async (req, res) => {
  try {
    const producto = await Producto.create(req.body);
    res.json({ ok: true, producto });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// ─── PEDIDOS ─────────────────────────────────────────────────────────────────
app.get("/api/pedidos", async (req, res) => {
  try {
    const pedidos = await Pedido.find()
      .populate("idCliente", "nombre ciudad")
      .populate("productos.idProducto", "nombre precio")
      .lean();
    res.json(pedidos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── CASO 1: Clientes frecuentes (≥ 2 pedidos) ───────────────────────────────
app.get("/api/consultas/clientes-frecuentes", async (req, res) => {
  try {
    const frecuentes = await Pedido.aggregate([
      { $group: { _id: "$idCliente", totalPedidos: { $sum: 1 } } },
      { $match: { totalPedidos: { $gte: 2 } } },
      {
        $lookup: {
          from: "clientes",
          localField: "_id",
          foreignField: "_id",
          as: "cliente",
        },
      },
      { $unwind: "$cliente" },
      {
        $project: {
          _id: 0,
          nombre: "$cliente.nombre",
          correo: "$cliente.correo",
          ciudad: "$cliente.ciudad",
          totalPedidos: 1,
        },
      },
      { $sort: { totalPedidos: -1 } },
    ]);
    res.json(frecuentes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── CASO 2: Stock crítico (stock < 5) ───────────────────────────────────────
app.get("/api/consultas/stock-critico", async (req, res) => {
  try {
    const criticos = await Producto.find(
      { stock: { $lt: 5 } },
      { nombre: 1, stock: 1, _id: 0 }
    ).sort({ stock: 1 }).lean();
    res.json(criticos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── CASO 3: Pedidos por ciudad ───────────────────────────────────────────────
app.get("/api/consultas/pedidos-por-ciudad/:ciudad", async (req, res) => {
  try {
    const clientes = await Cliente.find({ ciudad: req.params.ciudad }, "_id nombre").lean();
    const ids = clientes.map((c) => c._id);
    const pedidos = await Pedido.find({ idCliente: { $in: ids } })
      .populate("idCliente", "nombre ciudad")
      .populate("productos.idProducto", "nombre precio")
      .lean();
    res.json(pedidos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── CASO 4: Ticket promedio de un cliente ────────────────────────────────────
app.get("/api/consultas/ticket-promedio/:idCliente", async (req, res) => {
  try {
    const pedidos = await Pedido.find({ idCliente: req.params.idCliente })
      .populate("productos.idProducto", "precio")
      .lean();

    if (!pedidos.length) return res.json({ promedio: 0, totalPedidos: 0 });

    const totales = pedidos.map((p) =>
      p.productos.reduce(
        (acc, item) => acc + (item.idProducto?.precio || 0) * item.cantidad,
        0
      )
    );
    const promedio = totales.reduce((a, b) => a + b, 0) / totales.length;
    res.json({ promedio: +promedio.toFixed(2), totalPedidos: pedidos.length, totales });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── NUEVO PEDIDO con validación de stock (sin transacciones — standalone) ────
app.post("/api/pedidos", async (req, res) => {
  try {
    const { idCliente, productos } = req.body;

    // 1. Verificar existencia y stock de TODOS los productos antes de tocar nada
    const verificados = [];
    for (const item of productos) {
      const prod = await Producto.findById(item.idProducto);
      if (!prod)
        return res.status(400).json({ ok: false, error: `Producto con id "${item.idProducto}" no encontrado.` });
      if (prod.stock < item.cantidad)
        return res.status(400).json({
          ok: false,
          error: `Stock insuficiente para "${prod.nombre}". Disponible: ${prod.stock}, solicitado: ${item.cantidad}.`,
        });
      verificados.push({ prod, cantidad: item.cantidad });
    }

    // 2. Descontar stock uno a uno (ya validado arriba)
    for (const { prod, cantidad } of verificados) {
      await Producto.findByIdAndUpdate(prod._id, { $inc: { stock: -cantidad } });
    }

    // 3. Crear el pedido
    const pedido = await Pedido.create({ idCliente, productos });

    const populated = await Pedido.findById(pedido._id)
      .populate("idCliente", "nombre ciudad")
      .populate("productos.idProducto", "nombre precio")
      .lean();

    res.json({ ok: true, pedido: populated });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// ─── ACTUALIZACIÓN MASIVA: Arequipa → Lima ────────────────────────────────────
app.patch("/api/clientes/arequipa-a-lima", async (req, res) => {
  try {
    const resultado = await Cliente.updateMany(
      { ciudad: "Arequipa" },
      { $set: { ciudad: "Lima" } }
    );
    res.json({
      ok: true,
      modificados: resultado.modifiedCount,
      mensaje: `${resultado.modifiedCount} cliente(s) actualizados de Arequipa a Lima.`,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── INICIO ───────────────────────────────────────────────────────────────────
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
});