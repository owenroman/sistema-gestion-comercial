const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { db, inicializarBaseDeDatos } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const EXCHANGE_API_URL = process.env.EXCHANGE_API_URL || 'https://open.er-api.com/v6/latest/USD';

inicializarBaseDeDatos();

const allowedOrigins = process.env.FRONTEND_URL && process.env.FRONTEND_URL !== '*'
  ? process.env.FRONTEND_URL.split(',')
  : '*';
app.use(cors({ origin: allowedOrigins }));
app.use(express.json());
app.use(express.static(path.resolve(__dirname, '../../frontend')));

async function obtenerCotizacionPYG() {
  try {
    const respuesta = await fetch(EXCHANGE_API_URL);
    if (!respuesta.ok) throw new Error('Error al consultar API de divisas');
    const datos = await respuesta.json();
    return {
      tasa: datos.rates.PYG,
      actualizado: datos.time_last_update_utc,
      fuente: 'ExchangeRate-API (Tiempo Real)'
    };
  } catch (error) {
    return {
      tasa: 7800,
      actualizado: 'Valor de respaldo local',
      fuente: 'Respaldo del sistema'
    };
  }
}

// ==========================================
// ENDPOINTS DE LA API REST
// ==========================================

app.get('/api/dashboard', async (req, res) => {
  try {
    const cotizacion = await obtenerCotizacionPYG();
    const rowCli = db.prepare('SELECT COUNT(*) AS total FROM clientes').get();
    const rowVta = db.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(monto_pyg), 0) AS sumaPyg FROM ventas').get();
    const rowMer = db.prepare('SELECT COUNT(*) AS total FROM mercaderia').get();

    res.json({
      clientes: rowCli.total,
      ventas: rowVta.total,
      totalFacturadoPYG: rowVta.sumaPyg,
      mercaderia: rowMer.total,
      cotizacion
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al consultar el resumen general' });
  }
});

// CLIENTES
app.get('/api/clientes', (req, res) => {
  try {
    const { q } = req.query;
    let rows;
    if (q) {
      const stmt = db.prepare(`
        SELECT * FROM clientes 
        WHERE nombre LIKE ? OR apellido LIKE ? OR documento LIKE ? OR celular LIKE ? 
        ORDER BY id DESC
      `);
      rows = stmt.all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    } else {
      rows = db.prepare('SELECT * FROM clientes ORDER BY id DESC').all();
    }
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener la lista de clientes' });
  }
});

// Buscar cliente exacto por documento (para validar en Ventas)
app.get('/api/clientes/documento/:doc', (req, res) => {
  try {
    const cliente = db.prepare('SELECT * FROM clientes WHERE documento = ?').get(req.params.doc.trim());
    if (!cliente) {
      return res.status(404).json({ error: 'Cliente no encontrado con ese número de documento.' });
    }
    res.json(cliente);
  } catch (error) {
    res.status(500).json({ error: 'Error al buscar el cliente' });
  }
});

app.post('/api/clientes', (req, res) => {
  const { nombre, apellido, documento, celular } = req.body;

  if (!nombre || !apellido || !documento || !celular) {
    return res.status(400).json({ error: 'Todos los campos (nombre, apellido, documento, celular) son obligatorios.' });
  }

  try {
    const stmt = db.prepare('INSERT INTO clientes (nombre, apellido, documento, celular) VALUES (?, ?, ?, ?)');
    const info = stmt.run(nombre.trim(), apellido.trim(), documento.trim(), celular.trim());

    res.status(201).json({
      id: Number(info.lastInsertRowid),
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      documento: documento.trim(),
      celular: celular.trim()
    });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Ya existe un cliente registrado con ese número de documento.' });
    }
    res.status(500).json({ error: 'No se pudo guardar el cliente en la base de datos.' });
  }
});

// MERCADERIA / INVENTARIO
app.get('/api/mercaderia', (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM mercaderia ORDER BY id DESC').all();
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener inventario' });
  }
});

app.post('/api/mercaderia', (req, res) => {
  const { descripcion, precio, cantidad } = req.body;
  const precioNum = parseFloat(precio);
  const cantNum = parseInt(cantidad, 10);

  if (!descripcion || isNaN(precioNum) || precioNum <= 0 || isNaN(cantNum) || cantNum < 0) {
    return res.status(400).json({ error: 'Descripción, precio mayor a 0 y cantidad válida son obligatorios.' });
  }

  try {
    // Generacion automatica del codigo interno por detras
    const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS maxId FROM mercaderia').get();
    const siguienteNum = Number(maxRow.maxId) + 1;
    const codigoGenerado = `ART-${String(siguienteNum).padStart(4, '0')}`;

    const stmt = db.prepare('INSERT INTO mercaderia (codigo, descripcion, precio, cantidad) VALUES (?, ?, ?, ?)');
    const info = stmt.run(codigoGenerado, descripcion.trim(), precioNum, cantNum);

    res.status(201).json({
      id: Number(info.lastInsertRowid),
      codigo: codigoGenerado,
      descripcion: descripcion.trim(),
      precio: precioNum,
      cantidad: cantNum
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al guardar la mercadería en el inventario.' });
  }
});

// VENTAS
app.get('/api/ventas', (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM ventas ORDER BY id DESC').all();
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener ventas' });
  }
});

app.post('/api/ventas', async (req, res) => {
  const { cliente_documento, mercaderia_id, cantidad } = req.body;
  const cantNum = parseInt(cantidad, 10);

  if (!cliente_documento || !mercaderia_id || isNaN(cantNum) || cantNum <= 0) {
    return res.status(400).json({ error: 'Debe ingresar un documento de cliente, seleccionar un artículo y una cantidad válida.' });
  }

  try {
    // 1. Verificar que el cliente exista
    const cliente = db.prepare('SELECT * FROM clientes WHERE documento = ?').get(cliente_documento.trim());
    if (!cliente) {
      return res.status(404).json({ code: 'CLIENTE_NO_EXISTE', error: 'El número de documento no pertenece a ningún cliente registrado.' });
    }

    // 2. Verificar que el articulo exista en inventario
    const item = db.prepare('SELECT * FROM mercaderia WHERE id = ?').get(mercaderia_id);
    if (!item) {
      return res.status(404).json({ error: 'El artículo seleccionado no existe en el inventario.' });
    }

    if (item.cantidad < cantNum) {
      return res.status(400).json({ error: `Stock insuficiente. Solo quedan ${item.cantidad} unidades disponibles de "${item.descripcion}".` });
    }

    // 3. Calcular montos y cotizacion
    const montoPyg = item.precio * cantNum;
    const cotizacion = await obtenerCotizacionPYG();
    const montoUsd = Number((montoPyg / cotizacion.tasa).toFixed(2));
    const fecha = new Date().toLocaleDateString('es-PY');
    const nombreCompleto = `${cliente.nombre} ${cliente.apellido}`;

    // 4. Registrar venta y descontar stock
    const stmtVenta = db.prepare(`
      INSERT INTO ventas (cliente_nombre, cliente_documento, producto, cantidad, monto_pyg, monto_usd, cotizacion_aplicada, fecha) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const info = stmtVenta.run(nombreCompleto, cliente.documento, item.descripcion, cantNum, montoPyg, montoUsd, cotizacion.tasa, fecha);

    db.prepare('UPDATE mercaderia SET cantidad = cantidad - ? WHERE id = ?').run(cantNum, item.id);

    res.status(201).json({
      id: Number(info.lastInsertRowid),
      cliente_nombre: nombreCompleto,
      cliente_documento: cliente.documento,
      producto: item.descripcion,
      cantidad: cantNum,
      monto_pyg: montoPyg,
      monto_usd: montoUsd,
      fecha
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al procesar la venta.' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});