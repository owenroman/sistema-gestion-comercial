const { DatabaseSync } = require('node:sqlite');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const dbPath = path.resolve(__dirname, '..', process.env.DB_PATH || './database.sqlite');
const db = new DatabaseSync(dbPath);

function inicializarBaseDeDatos() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      apellido TEXT NOT NULL,
      documento TEXT NOT NULL UNIQUE,
      celular TEXT NOT NULL,
      fecha_registro DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS mercaderia (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo TEXT NOT NULL UNIQUE,
      descripcion TEXT NOT NULL,
      precio REAL NOT NULL,
      cantidad INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ventas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_nombre TEXT NOT NULL,
      cliente_documento TEXT NOT NULL,
      producto TEXT NOT NULL,
      cantidad INTEGER NOT NULL,
      monto_pyg REAL NOT NULL,
      monto_usd REAL NOT NULL,
      cotizacion_aplicada REAL NOT NULL,
      fecha TEXT NOT NULL
    );
  `);

  console.log('Base de datos SQLite verificada/inicializada correctamente en:', dbPath);
}

if (require.main === module) {
  inicializarBaseDeDatos();
}

module.exports = { db, inicializarBaseDeDatos };