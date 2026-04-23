const mongoose = require("mongoose");

mongoose.connect("mongodb://127.0.0.1:27017/tienda")
  .then(main)
  .catch(err => console.error("❌ Error de conexión:", err));

const Cliente  = mongoose.model("Cliente",  new mongoose.Schema({ nombre: String, correo: String, ciudad: String, edad: Number }));
const Producto = mongoose.model("Producto", new mongoose.Schema({ nombre: String, precio: Number, stock: Number }));
const Pedido   = mongoose.model("Pedido",   new mongoose.Schema({
  fecha: Date,
  idCliente: mongoose.Schema.Types.ObjectId,
  productos: [{ idProducto: mongoose.Schema.Types.ObjectId, cantidad: Number }]
}));

async function main() {
  console.log("\n========================================");
  console.log("        📦 BASE DE DATOS: tienda        ");
  console.log("========================================");

  // ── CLIENTES ──────────────────────────────────
  const clientes = await Cliente.find().lean();
  console.log(`\n👤 CLIENTES (${clientes.length})`);
  console.log("─".repeat(60));
  clientes.forEach((c, i) => {
    console.log(`  ${i + 1}. ${c.nombre.padEnd(18)} | ${c.correo.padEnd(22)} | ${c.ciudad.padEnd(10)} | ${c.edad} años`);
  });

  // ── PRODUCTOS ─────────────────────────────────
  const productos = await Producto.find().lean();
  console.log(`\n🛒 PRODUCTOS (${productos.length})`);
  console.log("─".repeat(60));
  productos.forEach((p, i) => {
    const stockLabel = p.stock < 5 ? `⚠️  ${p.stock}` : `✅ ${p.stock}`;
    console.log(`  ${i + 1}. ${p.nombre.padEnd(22)} | S/ ${String(p.precio).padEnd(8)} | Stock: ${stockLabel}`);
  });

  // ── PEDIDOS ───────────────────────────────────
  const pedidos = await Pedido.find()
    .populate("idCliente", "nombre ciudad")
    .populate("productos.idProducto", "nombre precio")
    .lean();

  console.log(`\n📋 PEDIDOS (${pedidos.length})`);
  console.log("─".repeat(60));
  pedidos.forEach((p, i) => {
    const total = p.productos.reduce((acc, item) => acc + (item.idProducto?.precio || 0) * item.cantidad, 0);
    const fecha = new Date(p.fecha).toLocaleDateString("es-PE");
    console.log(`\n  Pedido #${i + 1} — Cliente: ${p.idCliente?.nombre || "—"} (${p.idCliente?.ciudad || "—"}) — ${fecha}`);
    p.productos.forEach(item => {
      console.log(`     • ${(item.idProducto?.nombre || "—").padEnd(22)} x${item.cantidad}  →  S/ ${(item.idProducto?.precio || 0) * item.cantidad}`);
    });
    console.log(`     ${"Total:".padStart(38)} S/ ${total}`);
  });

  console.log("\n========================================\n");
  mongoose.disconnect();
}