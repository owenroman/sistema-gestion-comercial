let inventarioCache = [];
let documentoPendienteRedireccion = '';

document.addEventListener('DOMContentLoaded', () => {
  lucide.createIcons();

  document.getElementById('form-cliente').addEventListener('submit', registrarCliente);
  document.getElementById('form-venta').addEventListener('submit', registrarVenta);
  document.getElementById('form-mercaderia').addEventListener('submit', registrarMercaderia);

  cargarDashboard();
});

function cambiarPantalla(idPantalla) {
  document.querySelectorAll('.seccion-pantalla').forEach(sec => sec.classList.add('hidden'));
  document.querySelectorAll('.nav-item').forEach(btn => btn.classList.remove('active'));

  const seccion = document.getElementById(`pantalla-${idPantalla}`);
  const botonNav = document.getElementById(`nav-${idPantalla}`);

  if (seccion) seccion.classList.remove('hidden');
  if (botonNav) botonNav.classList.add('active');

  if (idPantalla === 'dashboard') cargarDashboard();
  if (idPantalla === 'consulta-clientes') cargarTodosClientes();
  if (idPantalla === 'carga-ventas') prepararPantallaVentas();
  if (idPantalla === 'carga-mercaderia') cargarMercaderia();
}

function mostrarAlerta(idElemento, tipo, mensaje) {
  const el = document.getElementById(idElemento);
  el.classList.remove('hidden', 'bg-emerald-50', 'border-emerald-300', 'text-emerald-800', 'bg-red-50', 'border-red-300', 'text-red-800');

  if (tipo === 'exito') {
    el.classList.add('bg-emerald-50', 'border-emerald-300', 'text-emerald-800');
  } else {
    el.classList.add('bg-red-50', 'border-red-300', 'text-red-800');
  }

  el.innerText = mensaje;
}

// ==========================================
// 1. DASHBOARD Y COTIZACION EN TIEMPO REAL
// ==========================================
async function cargarDashboard() {
  const indicador = document.getElementById('indicador-estado');
  const textoEstado = document.getElementById('texto-estado');

  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/dashboard`);
    if (!res.ok) throw new Error('Error en el servidor');
    const data = await res.json();

    document.getElementById('dash-cant-clientes').innerText = data.clientes;
    document.getElementById('dash-cant-ventas').innerText = data.ventas;
    document.getElementById('dash-total-pyg').innerText = `Gs. ${Number(data.totalFacturadoPYG).toLocaleString('es-PY')}`;
    document.getElementById('dash-cant-mercaderia').innerText = data.mercaderia;

    const tasaFormateada = Number(data.cotizacion.tasa).toLocaleString('es-PY');
    document.getElementById('header-cotizacion').innerText = `1 USD = Gs. ${tasaFormateada}`;
    document.getElementById('dash-cotizacion-detalle').innerText =
      `Valor actual: Gs. ${tasaFormateada} por dólar | Fuente: ${data.cotizacion.fuente}`;

    indicador.className = 'w-2 h-2 rounded-full bg-emerald-500';
    textoEstado.innerText = 'Sistema en línea';
  } catch (error) {
    indicador.className = 'w-2 h-2 rounded-full bg-red-500';
    textoEstado.innerText = 'Sin conexión con el servidor';
    document.getElementById('header-cotizacion').innerText = 'No disponible';
  }
}

// ==========================================
// 2. GESTION DE CLIENTES
// ==========================================
async function registrarCliente(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-guardar-cliente');
  btn.disabled = true;

  const payload = {
    nombre: document.getElementById('cli-nombre').value,
    apellido: document.getElementById('cli-apellido').value,
    documento: document.getElementById('cli-documento').value,
    celular: document.getElementById('cli-celular').value
  };

  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/clientes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al guardar el cliente');

    mostrarAlerta('alerta-cliente', 'exito', `Cliente "${data.nombre} ${data.apellido}" registrado correctamente.`);
    document.getElementById('form-cliente').reset();
  } catch (error) {
    mostrarAlerta('alerta-cliente', 'error', error.message);
  } finally {
    btn.disabled = false;
  }
}

async function cargarTodosClientes() {
  await consultarClientesAPI('');
}

async function buscarClientes() {
  const termino = document.getElementById('input-buscar-cliente').value.trim();
  await consultarClientesAPI(termino);
}

async function consultarClientesAPI(query) {
  const contenedor = document.getElementById('contenedor-clientes');
  contenedor.innerHTML = '<p class="text-xs text-gray-500 py-3">Buscando registros...</p>';

  try {
    const url = query
      ? `${CONFIG.API_BASE_URL}/clientes?q=${encodeURIComponent(query)}`
      : `${CONFIG.API_BASE_URL}/clientes`;

    const res = await fetch(url);
    if (!res.ok) throw new Error('No se pudo obtener la lista de clientes');
    const clientes = await res.json();

    if (clientes.length === 0) {
      contenedor.innerHTML = '<p class="text-xs text-gray-500 py-3">No se encontraron clientes que coincidan con la búsqueda.</p>';
      return;
    }

    let filas = clientes.map(c => `
      <tr class="hover:bg-gray-50">
        <td class="py-2.5 px-3 font-medium text-gray-900">${c.nombre} ${c.apellido}</td>
        <td class="py-2.5 px-3 font-mono text-gray-700">${c.documento}</td>
        <td class="py-2.5 px-3 text-gray-600">${c.celular}</td>
      </tr>
    `).join('');

    contenedor.innerHTML = `
      <table class="w-full text-left border-collapse text-xs">
        <thead>
          <tr class="bg-gray-50 border-b border-gray-200 text-gray-600 uppercase">
            <th class="py-2.5 px-3">Nombre y Apellido</th>
            <th class="py-2.5 px-3">Nro. Documento</th>
            <th class="py-2.5 px-3">Celular</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-200">${filas}</tbody>
      </table>
    `;
  } catch (error) {
    contenedor.innerHTML = `<p class="text-xs text-red-600 py-3">${error.message}</p>`;
  }
}

// ==========================================
// 3. INVENTARIO / MERCADERIA
// ==========================================
async function registrarMercaderia(e) {
  e.preventDefault();

  const payload = {
    descripcion: document.getElementById('mer-descripcion').value,
    precio: document.getElementById('mer-precio').value,
    cantidad: document.getElementById('mer-cantidad').value
  };

  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/mercaderia`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al guardar el artículo');

    mostrarAlerta('alerta-mercaderia', 'exito', `Artículo "${data.descripcion}" agregado con código ${data.codigo}.`);
    document.getElementById('form-mercaderia').reset();
    cargarMercaderia();
  } catch (error) {
    mostrarAlerta('alerta-mercaderia', 'error', error.message);
  }
}

async function cargarMercaderia() {
  const tbody = document.getElementById('tabla-mercaderia-body');
  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/mercaderia`);
    const items = await res.json();
    inventarioCache = items;

    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="py-4 text-center text-gray-500">No hay mercaderías registradas aún.</td></tr>';
      return;
    }

    tbody.innerHTML = items.map(m => `
      <tr class="hover:bg-gray-50">
        <td class="py-2.5 px-3 font-mono font-medium text-gray-900">${m.codigo}</td>
        <td class="py-2.5 px-3">${m.descripcion}</td>
        <td class="py-2.5 px-3 text-right font-medium">Gs. ${Number(m.precio).toLocaleString('es-PY')}</td>
        <td class="py-2.5 px-3 text-right font-semibold">${m.cantidad} unid.</td>
      </tr>
    `).join('');
  } catch (error) {
    tbody.innerHTML = '<tr><td colspan="4" class="py-4 text-center text-red-600">Error al cargar el inventario.</td></tr>';
  }
}

// ==========================================
// 4. REGISTRO Y LISTADO DE VENTAS + MODAL
// ==========================================
async function prepararPantallaVentas() {
  await cargarVentas();
  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/mercaderia`);
    inventarioCache = await res.json();

    const select = document.getElementById('vta-producto-select');
    const disponibles = inventarioCache.filter(item => item.cantidad > 0);

    if (disponibles.length === 0) {
      select.innerHTML = '<option value="">No hay artículos con stock disponible</option>';
    } else {
      select.innerHTML = '<option value="">Seleccione un artículo...</option>' +
        disponibles.map(m => `
          <option value="${m.id}" data-precio="${m.precio}">
            ${m.descripcion} - Gs. ${Number(m.precio).toLocaleString('es-PY')} (Stock: ${m.cantidad})
          </option>
        `).join('');
    }
    calcularTotalVentaPreview();
  } catch (error) {
    console.error('Error cargando productos para venta', error);
  }
}

function calcularTotalVentaPreview() {
  const select = document.getElementById('vta-producto-select');
  const cantidad = parseInt(document.getElementById('vta-cantidad').value, 10) || 0;
  const option = select.options[select.selectedIndex];
  const precio = option ? parseFloat(option.getAttribute('data-precio')) || 0 : 0;

  const total = precio * cantidad;
  document.getElementById('vta-total-preview').innerText = `Gs. ${total.toLocaleString('es-PY')}`;
}

async function verificarClienteVenta() {
  const doc = document.getElementById('vta-documento').value.trim();
  const info = document.getElementById('vta-cliente-info');

  if (!doc) {
    info.className = 'text-xs mt-1 text-red-600';
    info.innerText = 'Ingrese un número de documento primero.';
    return false;
  }

  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/clientes/documento/${encodeURIComponent(doc)}`);
    if (res.status === 404) {
      info.className = 'text-xs mt-1 text-amber-600';
      info.innerText = 'Cliente no encontrado.';
      abrirModalCliente(doc);
      return false;
    }
    if (!res.ok) throw new Error('Error al consultar cliente');

    const cliente = await res.json();
    info.className = 'text-xs mt-1 text-emerald-700 font-medium';
    info.innerText = `Cliente: ${cliente.nombre} ${cliente.apellido} (Cel: ${cliente.celular})`;
    return true;
  } catch (error) {
    info.className = 'text-xs mt-1 text-red-600';
    info.innerText = error.message;
    return false;
  }
}

function abrirModalCliente(doc) {
  documentoPendienteRedireccion = doc;
  document.getElementById('modal-cliente-no-existe').classList.remove('hidden');
}

function cerrarModalCliente() {
  document.getElementById('modal-cliente-no-existe').classList.add('hidden');
}

function redirigirANuevoCliente() {
  cerrarModalCliente();
  cambiarPantalla('carga-clientes');
  if (documentoPendienteRedireccion) {
    document.getElementById('cli-documento').value = documentoPendienteRedireccion;
    document.getElementById('cli-nombre').focus();
  }
}

async function registrarVenta(e) {
  e.preventDefault();

  const doc = document.getElementById('vta-documento').value.trim();
  const mercaderiaId = document.getElementById('vta-producto-select').value;
  const cantidad = document.getElementById('vta-cantidad').value;

  const payload = {
    cliente_documento: doc,
    mercaderia_id: mercaderiaId,
    cantidad: cantidad
  };

  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/ventas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      if (data.code === 'CLIENTE_NO_EXISTE') {
        abrirModalCliente(doc);
        return;
      }
      throw new Error(data.error || 'Error al registrar la venta');
    }

    mostrarAlerta('alerta-venta', 'exito', `Venta registrada a ${data.cliente_nombre} (Equivalente: USD ${data.monto_usd}).`);
    document.getElementById('form-venta').reset();
    document.getElementById('vta-cliente-info').className = 'text-xs mt-1 text-gray-500';
    document.getElementById('vta-cliente-info').innerText = 'Ingrese el documento y presione Validar.';
    prepararPantallaVentas();
  } catch (error) {
    mostrarAlerta('alerta-venta', 'error', error.message);
  }
}

async function cargarVentas() {
  const tbody = document.getElementById('tabla-ventas-body');
  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/ventas`);
    const ventas = await res.json();

    if (ventas.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-4 text-center text-gray-500">No hay ventas registradas aún.</td></tr>';
      return;
    }

    tbody.innerHTML = ventas.map(v => `
      <tr class="hover:bg-gray-50">
        <td class="py-2.5 px-3 text-gray-600">${v.fecha}</td>
        <td class="py-2.5 px-3 font-medium text-gray-900">${v.cliente_nombre} <span class="text-gray-400 font-normal">(${v.cliente_documento})</span></td>
        <td class="py-2.5 px-3">${v.producto}</td>
        <td class="py-2.5 px-3 text-center">${v.cantidad}</td>
        <td class="py-2.5 px-3 text-right font-medium">Gs. ${Number(v.monto_pyg).toLocaleString('es-PY')}</td>
        <td class="py-2.5 px-3 text-right text-emerald-700 font-semibold">$ ${Number(v.monto_usd).toFixed(2)}</td>
      </tr>
    `).join('');
  } catch (error) {
    tbody.innerHTML = '<tr><td colspan="6" class="py-4 text-center text-red-600">Error al cargar el historial de ventas.</td></tr>';
  }
}