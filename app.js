// ================= CONEXIÓN SUPABASE =================
const SUPABASE_URL = 'https://dukagenda-proxy.deineruere.workers.dev';
const SUPABASE_KEY = 'sb_publishable_KnrCzE7SZCWFbPfYmjKPoQ_1vw07Wzp';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ================= DATOS POR DEFECTO =================
const PLACEHOLDER_FOTO = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Crect width='120' height='120' fill='%23dddddd'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' font-size='14' fill='%23666666'%3ESin foto%3C/text%3E%3C/svg%3E";

const DEFAULT_CONFIG = {
  nombreBarberia: 'Tu Barbería',
  telefono: '573000000000',
  diasAbiertos: [1, 2, 3, 4, 5, 6],
  horasManana: [
    { valor: '9:00 a. m.', label: '9:00', activo: true },
    { valor: '10:00 a. m.', label: '10:00', activo: false },
    { valor: '10:30 a. m.', label: '10:30', activo: true },
    { valor: '11:30 a. m.', label: '11:30', activo: true }
  ],
  horasTarde: [
    { valor: '2:00 p. m.', label: '2:00', activo: true },
    { valor: '3:00 p. m.', label: '3:00', activo: false },
    { valor: '3:30 p. m.', label: '3:30', activo: true },
    { valor: '4:30 p. m.', label: '4:30', activo: true },
    { valor: '5:30 p. m.', label: '5:30', activo: false },
    { valor: '6:30 p. m.', label: '6:30', activo: true }
  ]
};

const DEFAULT_BARBEROS = [
  { id: 1, nombre: 'Nicolás', foto: 'https://i.pravatar.cc/150?img=11' },
  { id: 2, nombre: 'Mateo', foto: 'https://i.pravatar.cc/150?img=12' },
  { id: 3, nombre: 'Andrés', foto: 'https://i.pravatar.cc/150?img=13' }
];

const DEFAULT_SERVICIOS = [
  { id: 1, nombre: 'CORTE', desc: 'Lavado, corte y peinado', precio: '$45.000', tiempo: '1 h' },
  { id: 2, nombre: 'CORTE Y BARBA', desc: 'Con navaja y toalla caliente', precio: '$65.000', tiempo: '1 h 15 min' },
  { id: 3, nombre: 'BARBA', desc: 'Perfilado, toalla caliente y aceites', precio: '$35.000', tiempo: '45 min' },
  { id: 4, nombre: 'AFEITADO CLÁSICO', desc: 'Espuma caliente y bálsamo', precio: '$40.000', tiempo: '45 min' },
  { id: 5, nombre: 'FULL DUKA', desc: 'Corte, barba, mascarilla y bebida', precio: '$95.000', tiempo: '1 h 45 min' }
];

let config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
let SERVICIOS = JSON.parse(JSON.stringify(DEFAULT_SERVICIOS));
let BARBEROS = JSON.parse(JSON.stringify(DEFAULT_BARBEROS));
let ocupadasCache = [];

// ================= CACHÉ LOCAL PARA CARGA RÁPIDA =================
function cargarCacheLocal() {
  try {
    const c = localStorage.getItem('duka_cache_config');
    const s = localStorage.getItem('duka_cache_servicios');
    const b = localStorage.getItem('duka_cache_barberos');
    const o = localStorage.getItem('duka_cache_ocupadas');
    if (c) config = { ...DEFAULT_CONFIG, ...JSON.parse(c) };
    if (s) {
      const parsed = JSON.parse(s);
      if (Array.isArray(parsed) && parsed.length) SERVICIOS = parsed;
    }
    if (b) {
      const parsed = JSON.parse(b);
      if (Array.isArray(parsed) && parsed.length) BARBEROS = parsed;
    }
    if (o) {
      const parsed = JSON.parse(o);
      if (Array.isArray(parsed)) ocupadasCache = parsed;
    }
  } catch (e) {}
}

function guardarCacheLocal() {
  try {
    localStorage.setItem('duka_cache_config', JSON.stringify(config));
    localStorage.setItem('duka_cache_servicios', JSON.stringify(SERVICIOS));
    localStorage.setItem('duka_cache_barberos', JSON.stringify(BARBEROS));
    localStorage.setItem('duka_cache_ocupadas', JSON.stringify(ocupadasCache));
  } catch (e) {}
}

// ================= DOM =================
const content = document.getElementById('appContent');
const stepBadge = document.getElementById('stepBadge');
const progressFill = document.getElementById('progressFill');
const nombreBarberiaEl = document.getElementById('nombreBarberia');

// ================= FECHAS =================
function obtenerFechaKey(fecha) {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function claveCita(barberoId, fecha, horaValor) {
  return `${obtenerFechaKey(fecha)}|${barberoId}|${horaValor}`;
}

function estaOcupada(barberoId, fecha, horaValor) {
  return ocupadasCache.includes(claveCita(barberoId, fecha, horaValor));
}

function parsearHoraFecha(fechaBase, horaValor) {
  const match = horaValor.match(/(\d{1,2}):(\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)/i);
  if (!match) return null;
  let horas = parseInt(match[1], 10);
  const minutos = parseInt(match[2], 10);
  const esPM = /p/i.test(match[3]);
  if (esPM && horas < 12) horas += 12;
  if (!esPM && horas === 12) horas = 0;
  return new Date(
    fechaBase.getFullYear(), fechaBase.getMonth(), fechaBase.getDate(),
    horas, minutos, 0, 0
  ).getTime();
}

const NOMBRES_DIAS_CORTOS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
const NOMBRES_DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function obtenerProximosDias() {
  const dias = [];
  const hoy = new Date();
  for (let i = 0; i < 7; i++) {
    const fecha = new Date(hoy);
    fecha.setDate(hoy.getDate() + i);
    const indiceDia = fecha.getDay();
    const textoLargo = `${NOMBRES_DIAS_LARGOS[indiceDia]} ${fecha.getDate()} de ${fecha.toLocaleDateString('es-CO', { month: 'long' })}`;
    dias.push({
      fecha,
      indiceDia,
      diaSemanaCorto: NOMBRES_DIAS_CORTOS[indiceDia],
      numeroDia: fecha.getDate(),
      textoLargo,
      deshabilitado: !config.diasAbiertos.includes(indiceDia)
    });
  }
  return dias;
}

// ================= SUPABASE: CARGAR DATOS =================
async function cargarTodoDeSupabase() {
  try {
    const hoyKey = obtenerFechaKey(new Date());
    const [resConfig, resBarberos, resServicios, resCitas] = await Promise.all([
      db.from('config').select('*').eq('id', 1).maybeSingle(),
      db.from('barberos').select('*').order('id'),
      db.from('servicios').select('*').order('id'),
      db.from('citas').select('barbero_id, fecha, hora').gte('fecha', hoyKey)
    ]);

    let cambio = false;

    if (resConfig.data) {
      const c = resConfig.data;
      config = {
        nombreBarberia: c.nombre_barberia || 'Tu Barbería',
        telefono: c.telefono || '573000000000',
        diasAbiertos: c.dias_abiertos || [1, 2, 3, 4, 5, 6],
        horasManana: Array.isArray(c.horas_manana) && c.horas_manana.length ? c.horas_manana : DEFAULT_CONFIG.horasManana,
        horasTarde: Array.isArray(c.horas_tarde) && c.horas_tarde.length ? c.horas_tarde : DEFAULT_CONFIG.horasTarde
      };
      cambio = true;
    }

    if (resBarberos.data && resBarberos.data.length > 0) {
      BARBEROS = resBarberos.data;
      cambio = true;
    }

    if (resServicios.data && resServicios.data.length > 0) {
      SERVICIOS = resServicios.data.map(s => ({
        id: s.id,
        nombre: s.nombre,
        desc: s.descripcion,
        precio: s.precio,
        tiempo: s.tiempo
      }));
      cambio = true;
    }

    if (resCitas.data) {
      ocupadasCache = resCitas.data.map(c => `${c.fecha}|${c.barbero_id}|${c.hora}`);
      cambio = true;
    }

    if (nombreBarberiaEl) nombreBarberiaEl.textContent = config.nombreBarberia;
    guardarCacheLocal();

    if (cambio) render();
  } catch (err) {
    console.error('Error cargando Supabase:', err);
  }
}

async function refrescarOcupadas() {
  try {
    const hoyKey = obtenerFechaKey(new Date());
    const { data } = await db.from('citas').select('barbero_id, fecha, hora').gte('fecha', hoyKey);
    if (data) {
      ocupadasCache = data.map(c => `${c.fecha}|${c.barbero_id}|${c.hora}`);
      guardarCacheLocal();
    }
  } catch (e) {
    console.error('Error refrescando ocupadas:', e);
  }
}

// ================= ESTADO RESERVA =================
let paso = 1;
let reserva = {
  barbero: null,
  servicio: null,
  dia: null,
  hora: null,
  cliente: '',
  telefonoCliente: ''
};

if (nombreBarberiaEl) {
  nombreBarberiaEl.addEventListener('blur', async () => {
    const nuevo = nombreBarberiaEl.textContent.trim() || 'Tu Barbería';
    config.nombreBarberia = nuevo;
    guardarCacheLocal();
    await db.from('config').update({ nombre_barberia: nuevo }).eq('id', 1);
  });
}

function asegurarBotonAdmin() {
  const headerRight = document.querySelector('.header-right') || (stepBadge ? stepBadge.parentElement : null);
  if (!headerRight) return;

  let btnAdmin = document.getElementById('btnAbrirAdmin');
  if (!btnAdmin) {
    btnAdmin = document.createElement('button');
    btnAdmin.id = 'btnAbrirAdmin';
    btnAdmin.className = 'btn-admin';
    btnAdmin.textContent = '⚙️ Dueño';
    headerRight.appendChild(btnAdmin);
  }
  btnAdmin.onclick = () => window.abrirAdmin();
}

// ================= RENDER =================
function render() {
  if (!content) return;

  if (paso === 5) {
    stepBadge.textContent = 'CITA AGENDADA';
    progressFill.style.width = '100%';
  } else {
    stepBadge.textContent = `PASO ${paso}/4`;
    progressFill.style.width = `${(paso / 4) * 100}%`;
  }

  if (paso === 1) {
    content.innerHTML = `
      <h2 class="titulo-paso">Elige tu barbero</h2>
      <div class="grid-barberos">
        ${BARBEROS.map(b => `
          <div class="tarjeta-barbero" onclick="seleccionarBarbero(${b.id})">
            <img src="${b.foto}" alt="${b.nombre}" loading="lazy" decoding="async">
            <h3>${b.nombre}</h3>
          </div>
        `).join('')}
      </div>
    `;
  }

  if (paso === 2) {
    content.innerHTML = `
      <div class="barbero-seleccionado">
        <div class="barbero-info">
          <img src="${reserva.barbero.foto}" loading="lazy" decoding="async">
          <div>
            <small>Tu barbero</small>
            <strong>${reserva.barbero.nombre}</strong>
          </div>
        </div>
        <button class="btn-cambiar" onclick="irAlPaso(1)">Cambiar</button>
      </div>

      <h2 class="titulo-paso">Elige tu servicio</h2>

      <div class="lista-servicios">
        ${SERVICIOS.map(s => {
          const activo = reserva.servicio?.id === s.id ? 'activo' : '';
          return `
            <div class="tarjeta-servicio ${activo}" onclick="seleccionarServicio(${s.id})">
              <div class="servicio-izq">
                <div class="check-box"></div>
                <div>
                  <div class="servicio-nombre">${s.nombre}</div>
                  <div class="servicio-desc">${s.desc}</div>
                </div>
              </div>
              <div class="servicio-der">
                <div class="servicio-precio">${s.precio}</div>
                <div class="servicio-tiempo">${s.tiempo}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <button class="btn-principal" ${!reserva.servicio ? 'disabled' : ''} onclick="irAlPaso(3)">
        <span>Continuar ${reserva.servicio ? '· ' + reserva.servicio.precio : ''}</span>
        <span>→</span>
      </button>

      <button class="btn-volver" onclick="irAlPaso(1)">← Volver</button>
    `;
  }

  if (paso === 3) {
    const dias = obtenerProximosDias();
    const mesActual = dias[0].fecha.toLocaleDateString('es-CO', { month: 'long' });

    content.innerHTML = `
      <div class="barbero-seleccionado">
        <div class="barbero-info">
          <img src="${reserva.barbero.foto}" loading="lazy" decoding="async">
          <div>
            <small>Tu barbero</small>
            <strong>${reserva.barbero.nombre}</strong>
            <div class="sub-servicio">${reserva.servicio.nombre} · ${reserva.servicio.tiempo}</div>
          </div>
        </div>
        <button class="btn-cambiar" onclick="irAlPaso(2)">Cambiar</button>
      </div>

      <h2 class="titulo-paso">¿Cuándo vienes?</h2>

      <div class="calendario-header">
        <span class="mes-actual">${mesActual}</span>
        <span class="aviso-horario">Abrimos según agenda</span>
      </div>

      <div class="dias-grid">
        ${dias.map((d, i) => {
          const activo = reserva.dia?.fecha.getTime() === d.fecha.getTime() ? 'activo' : '';
          const deshab = d.deshabilitado ? 'deshabilitado' : '';
          return `
            <div class="dia-item ${activo} ${deshab}" onclick="seleccionarDia(${i})">
              <small>${d.diaSemanaCorto}</small>
              <strong>${d.numeroDia}</strong>
            </div>
          `;
        }).join('')}
      </div>

      ${reserva.dia ? `
        <div class="grupo-horas">
          <div class="grupo-titulo">MAÑANA</div>
          <div class="horas-grid">
            ${config.horasManana.map((h, idx) => {
              const ocupada = estaOcupada(reserva.barbero.id, reserva.dia.fecha, h.valor);
              const bloqueada = !h.activo || ocupada;
              return `
                <button class="hora-btn ${reserva.hora?.valor === h.valor ? 'activo' : ''}"
                  ${bloqueada ? 'disabled' : ''}
                  onclick="seleccionarHora('manana', ${idx})">
                  ${h.label}
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="grupo-horas">
          <div class="grupo-titulo">TARDE</div>
          <div class="horas-grid">
            ${config.horasTarde.map((h, idx) => {
              const ocupada = estaOcupada(reserva.barbero.id, reserva.dia.fecha, h.valor);
              const bloqueada = !h.activo || ocupada;
              return `
                <button class="hora-btn ${reserva.hora?.valor === h.valor ? 'activo' : ''}"
                  ${bloqueada ? 'disabled' : ''}
                  onclick="seleccionarHora('tarde', ${idx})">
                  ${h.label}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      ` : `<p style="color:#666; font-size:13px;">Selecciona un día para ver los horarios disponibles.</p>`}

      <div class="resumen-fecha">
        ${reserva.dia && reserva.hora ? `${reserva.dia.textoLargo} · ${reserva.hora.valor}` : ''}
      </div>

      <button class="btn-principal" ${(!reserva.dia || !reserva.hora) ? 'disabled' : ''} onclick="irAlPaso(4)">
        <span>Continuar</span>
        <span>→</span>
      </button>

      <button class="btn-volver" onclick="irAlPaso(2)">← Volver</button>
    `;
  }

  if (paso === 4) {
    content.innerHTML = `
      <h2 class="titulo-paso">Revisa tu cita</h2>

      <div class="ticket-card">
        <div class="ticket-hero">
          <div>
            <small>Tu barbero</small>
            <h3>${reserva.barbero.nombre}</h3>
            <div class="ticket-hora">${reserva.hora.label}</div>
          </div>
          <img src="${reserva.barbero.foto}" loading="lazy" decoding="async">
        </div>

        <div class="ticket-body">
          <div class="fila-resumen">
            <span>Día</span>
            <strong>${reserva.dia.textoLargo}</strong>
          </div>
          <div class="fila-resumen">
            <span>Servicio</span>
            <strong>${reserva.servicio.nombre} · ${reserva.servicio.tiempo}</strong>
          </div>
          <div class="fila-resumen">
            <span>Precio</span>
            <strong>${reserva.servicio.precio}</strong>
          </div>
        </div>
      </div>

      <input type="text" id="inputCliente" class="input-cliente"
        placeholder="Escribe tu nombre (Ej: Andrés)"
        value="${reserva.cliente}">

      <input type="tel" id="inputTelefonoCliente" class="input-cliente"
        placeholder="Tu WhatsApp con indicativo (Ej: 573001234567)"
        value="${reserva.telefonoCliente}">

      <button class="btn-principal" onclick="confirmarCita()">
        <span>Confirmar cita y enviar WhatsApp</span>
        <span>→</span>
      </button>

      <button class="btn-volver" onclick="irAlPaso(3)">← Volver</button>
    `;
  }

  if (paso === 5) {
    content.innerHTML = `
      <div class="pantalla-listo">
        <div class="icono-check">✓</div>
        <h2>¡Listo, ${reserva.cliente}!</h2>
        <p>Tu cita quedó agendada.</p>

        <div class="listo-card">
          <img src="${reserva.barbero.foto}" loading="lazy" decoding="async">
          <div>
            <strong>${reserva.hora.valor}</strong>
            <span>${reserva.dia.textoLargo}</span><br>
            <span>${reserva.servicio.nombre} con ${reserva.barbero.nombre} · ${reserva.servicio.precio}</span>
          </div>
        </div>

        <button class="btn-principal" onclick="confirmarWhatsApp()">
          <span>Reenviar confirmación a WhatsApp</span>
          <span>→</span>
        </button>

        <button class="btn-secundario" onclick="reiniciarApp()">
          Agendar otra cita
        </button>
      </div>
    `;
  }
}

// ================= ACCIONES =================
window.irAlPaso = (n) => {
  paso = n;
  render();
  if (n === 3) {
    refrescarOcupadas().then(() => {
      if (paso === 3) render();
    });
  }
};

window.seleccionarBarbero = (id) => {
  reserva.barbero = BARBEROS.find(b => b.id === id);
  irAlPaso(2);
};

window.seleccionarServicio = (id) => {
  reserva.servicio = SERVICIOS.find(s => s.id === id);
  render();
};

window.seleccionarDia = (indice) => {
  const dia = obtenerProximosDias()[indice];
  if (!dia || dia.deshabilitado) return;
  reserva.dia = dia;
  reserva.hora = null;
  render();
  refrescarOcupadas().then(() => {
    if (paso === 3) render();
  });
};

window.seleccionarHora = (turno, idx) => {
  const lista = turno === 'manana' ? config.horasManana : config.horasTarde;
  const h = lista[idx];
  if (!h || !h.activo) return;
  if (reserva.dia && estaOcupada(reserva.barbero.id, reserva.dia.fecha, h.valor)) return;
  reserva.hora = { ...h };
  render();
};

window.confirmarCita = async () => {
  const nombre = document.getElementById('inputCliente')?.value.trim();
  const telCliente = document.getElementById('inputTelefonoCliente')?.value.replace(/\D/g, '') || '';

  if (!nombre) {
    alert('Por favor escribe tu nombre antes de confirmar.');
    return;
  }

  if (reserva.dia && reserva.hora && estaOcupada(reserva.barbero.id, reserva.dia.fecha, reserva.hora.valor)) {
    alert('Esa hora ya fue ocupada por otro cliente. Elige otra.');
    paso = 3;
    reserva.hora = null;
    render();
    refrescarOcupadas().then(() => { if (paso === 3) render(); });
    return;
  }

  reserva.cliente = nombre;
  reserva.telefonoCliente = telCliente;
  const timestampCita = parsearHoraFecha(reserva.dia.fecha, reserva.hora.valor);

  const { error } = await db.from('citas').insert([{
    barbero_id: reserva.barbero.id,
    fecha: obtenerFechaKey(reserva.dia.fecha),
    hora: reserva.hora.valor,
    cliente: reserva.cliente,
    telefono_cliente: reserva.telefonoCliente,
    servicio_id: reserva.servicio.id,
    servicio_nombre: reserva.servicio.nombre,
    servicio_precio: reserva.servicio.precio,
    barbero_nombre: reserva.barbero.nombre,
    dia_texto: reserva.dia.textoLargo,
    hora_valor: reserva.hora.valor,
    timestamp_cita: timestampCita
  }]);

 if (error) {
  console.error('Error insertando cita:', error);
  alert(`ERROR:\nCódigo: ${error.code}\nMensaje: ${error.message}\nDetalle: ${error.details}\nPista: ${error.hint}`);
  paso = 3;
  reserva.hora = null;
  await refrescarOcupadas();
  render();
  return;
}

  ocupadasCache.push(claveCita(reserva.barbero.id, reserva.dia.fecha, reserva.hora.valor));
  guardarCacheLocal();
  paso = 5;
  render();
  window.confirmarWhatsApp();
};

window.confirmarWhatsApp = () => {
  const nombreBarberia = config.nombreBarberia || 'Mi Barbería';
  const telefonoBarberia = (config.telefono || '573000000000').replace(/\D/g, '');

  const mensaje = `¡Hola ${nombreBarberia}! Confirmo mi cita en DUKAGENDA:%0A%0A` +
    `👤 Cliente: ${reserva.cliente}%0A` +
    `✂️ Barbero: ${reserva.barbero.nombre}%0A` +
    `💈 Servicio: ${reserva.servicio.nombre} (${reserva.servicio.precio})%0A` +
    `📅 Día: ${reserva.dia.textoLargo}%0A` +
    `⏰ Hora: ${reserva.hora.valor}`;

  window.open(`https://wa.me/${telefonoBarberia}?text=${mensaje}`, '_blank');
};

window.reiniciarApp = () => {
  reserva = { barbero: null, servicio: null, dia: null, hora: null, cliente: '', telefonoCliente: '' };
  paso = 1;
  render();
};

// ================= PANEL DEL DUEÑO =================
let adminOverlay = null;

function filaHoraHtml(turno, h) {
  return `
    <div class="admin-row" data-turno="${turno}" data-activo="${h.activo ? '1' : '0'}">
      <input type="text" class="input-hora-valor" value="${h.valor}" placeholder="Ej: 9:00 a. m.">
      <input type="text" class="input-hora-label" value="${h.label}" placeholder="9:00" style="width:65px; flex:none;">
      <button type="button" class="btn-toggle-hora ${h.activo ? 'on' : 'off'}" onclick="toggleHoraAdmin(this)">
        ${h.activo ? 'Disponible' : 'Ocupado'}
      </button>
      <button type="button" class="btn-eliminar" onclick="this.parentElement.remove()">✕</button>
    </div>
  `;
}

function filaServicioHtml(s) {
  return `
    <div class="admin-row admin-row-servicio" data-id="${s.id || ''}">
      <div style="display:flex; flex-direction:column; gap:4px; flex:1;">
        <input type="text" class="srv-nombre" value="${s.nombre}" placeholder="Nombre del corte">
        <input type="text" class="srv-desc" value="${s.desc}" placeholder="Descripción">
      </div>
      <input type="text" class="input-precio srv-precio" value="${s.precio}" placeholder="$45.000">
      <input type="text" class="input-tiempo srv-tiempo" value="${s.tiempo}" placeholder="45 min">
      <button type="button" class="btn-eliminar" onclick="this.parentElement.remove()">✕</button>
    </div>
  `;
}

function filaBarberoHtml(b) {
  const fotoActual = b.foto || PLACEHOLDER_FOTO;
  return `
    <div class="admin-row admin-row-barbero" data-id="${b.id || ''}" data-foto="${b.foto || ''}">
      <img class="barbero-preview" src="${fotoActual}" alt="Vista previa" loading="lazy" decoding="async">
      <input type="text" class="barbero-nombre" value="${b.nombre}" placeholder="Nombre del barbero">
      <label class="btn-foto-label">
        Galería
        <input type="file" accept="image/*" class="barbero-foto-file" onchange="cambiarFotoBarbero(this)">
      </label>
      <button type="button" class="btn-eliminar" onclick="this.parentElement.remove()">✕</button>
    </div>
  `;
}

window.cambiarFotoBarbero = (input) => {
  const file = input.files && input.files[0];
  if (!file) return;

  const row = input.closest('.admin-row-barbero');
  const preview = row.querySelector('.barbero-preview');

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const MAX_SIZE = 220;
      let w = img.width;
      let h = img.height;

      if (w > h) {
        if (w > MAX_SIZE) { h = Math.round((h * MAX_SIZE) / w); w = MAX_SIZE; }
      } else {
        if (h > MAX_SIZE) { w = Math.round((w * MAX_SIZE) / h); h = MAX_SIZE; }
      }

      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
      row.dataset.foto = dataUrl;
      if (preview) preview.src = dataUrl;
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
};

function construirPanelAdmin() {
  if (adminOverlay) adminOverlay.remove();

  adminOverlay = document.createElement('div');
  adminOverlay.id = 'adminOverlay';
  adminOverlay.className = 'admin-overlay';

  const horasMananaHtml = config.horasManana.map(h => filaHoraHtml('manana', h)).join('');
  const horasTardeHtml = config.horasTarde.map(h => filaHoraHtml('tarde', h)).join('');
  const serviciosHtml = SERVICIOS.map(s => filaServicioHtml(s)).join('');
  const barberosHtml = BARBEROS.map(b => filaBarberoHtml(b)).join('');

  const diasHtml = NOMBRES_DIAS_CORTOS.map((nombre, idx) => {
    const abierto = config.diasAbiertos.includes(idx) ? 'abierto' : '';
    return `<button type="button" class="dia-toggle ${abierto}" data-dia="${idx}" onclick="toggleDiaAdmin(this)">${nombre}</button>`;
  }).join('');

  adminOverlay.innerHTML = `
    <div class="admin-modal">
      <div class="admin-header">
        <h2>Panel del Dueño</h2>
        <button type="button" class="btn-cerrar" onclick="cerrarAdmin()">✕</button>
      </div>

      <div class="admin-section">
        <h3>1. Datos de la barbería</h3>
        <div class="admin-field">
          <label>Nombre de la barbería</label>
          <input id="adminNombre" class="admin-input" type="text" value="${config.nombreBarberia}">
        </div>
        <div class="admin-field">
          <label>WhatsApp para recibir citas (ej: 57300...)</label>
          <input id="adminTelefono" class="admin-input" type="text" value="${config.telefono}">
        </div>
      </div>

      <div class="admin-section">
        <h3>2. Días que abres</h3>
        <div class="admin-dias">${diasHtml}</div>
      </div>

      <div class="admin-section">
        <h3>3. Horarios — Mañana</h3>
        <div id="adminListaManana">${horasMananaHtml}</div>
        <button type="button" class="btn-agregar" onclick="agregarHoraAdmin('manana')">+ Agregar horario de mañana</button>
      </div>

      <div class="admin-section">
        <h3>4. Horarios — Tarde</h3>
        <div id="adminListaTarde">${horasTardeHtml}</div>
        <button type="button" class="btn-agregar" onclick="agregarHoraAdmin('tarde')">+ Agregar horario de tarde</button>
      </div>

      <div class="admin-section">
        <h3>5. Cortes y Servicios</h3>
        <div id="adminListaServicios">${serviciosHtml}</div>
        <button type="button" class="btn-agregar" onclick="agregarServicioAdmin()">+ Agregar servicio</button>
      </div>

      <div class="admin-section">
        <h3>6. Barberos</h3>
        <div id="adminListaBarberos">${barberosHtml}</div>
        <button type="button" class="btn-agregar" onclick="agregarBarberoAdmin()">+ Agregar barbero</button>
      </div>

      <div class="admin-footer">
        <button class="btn-principal" onclick="guardarCambiosAdmin()">
          <span>Guardar cambios</span>
          <span>✓</span>
        </button>
        <button class="btn-secundario" onclick="liberarHorariosOcupados()">
          Liberar horarios ocupados
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(adminOverlay);
}

window.toggleDiaAdmin = (btn) => btn.classList.toggle('abierto');

window.toggleHoraAdmin = (btn) => {
  const row = btn.parentElement;
  const activo = row.dataset.activo === '1';
  row.dataset.activo = activo ? '0' : '1';
  btn.className = `btn-toggle-hora ${!activo ? 'on' : 'off'}`;
  btn.textContent = !activo ? 'Disponible' : 'Ocupado';
};

window.agregarHoraAdmin = (turno) => {
  const cont = document.getElementById(turno === 'manana' ? 'adminListaManana' : 'adminListaTarde');
  const div = document.createElement('div');
  div.innerHTML = filaHoraHtml(turno, { valor: '12:00 p. m.', label: '12:00', activo: true });
  cont.appendChild(div.firstElementChild);
};

window.agregarServicioAdmin = () => {
  const cont = document.getElementById('adminListaServicios');
  const div = document.createElement('div');
  div.innerHTML = filaServicioHtml({ nombre: '', desc: '', precio: '', tiempo: '' });
  cont.appendChild(div.firstElementChild);
};

window.agregarBarberoAdmin = () => {
  const cont = document.getElementById('adminListaBarberos');
  const div = document.createElement('div');
  div.innerHTML = filaBarberoHtml({ nombre: '', foto: '' });
  cont.appendChild(div.firstElementChild);
};

window.cerrarAdmin = () => {
  if (adminOverlay) {
    adminOverlay.remove();
    adminOverlay = null;
  }
};

window.liberarHorariosOcupados = async () => {
  if (!confirm('¿Desbloquear todas las horas ocupadas?')) return;
  await db.from('citas').delete().neq('id', 0);
  ocupadasCache = [];
  guardarCacheLocal();
  alert('Horarios liberados.');
  cerrarAdmin();
  render();
};

window.guardarCambiosAdmin = async () => {
  const btnGuardar = adminOverlay?.querySelector('.admin-footer .btn-principal span');
  if (btnGuardar) btnGuardar.textContent = 'Guardando...';

  const nuevoNombre = document.getElementById('adminNombre').value.trim() || 'Tu Barbería';
  const nuevoTel = document.getElementById('adminTelefono').value.trim() || '573000000000';

  const diasAbiertos = [];
  document.querySelectorAll('.dia-toggle').forEach(btn => {
    if (btn.classList.contains('abierto')) diasAbiertos.push(Number(btn.dataset.dia));
  });

  const leerHoras = (selector) => {
    const lista = [];
    document.querySelectorAll(`${selector} .admin-row`).forEach(row => {
      const valor = row.querySelector('.input-hora-valor').value.trim();
      const label = row.querySelector('.input-hora-label').value.trim();
      if (!valor) return;
      lista.push({ valor, label: label || valor, activo: row.dataset.activo === '1' });
    });
    return lista;
  };

  const horasManana = leerHoras('#adminListaManana');
  const horasTarde = leerHoras('#adminListaTarde');

  // Servicios
  const serviciosNuevos = [];
  document.querySelectorAll('.admin-row-servicio').forEach(row => {
    const id = row.dataset.id ? Number(row.dataset.id) : null;
    const nombre = row.querySelector('.srv-nombre').value.trim();
    const descripcion = row.querySelector('.srv-desc').value.trim() || 'Servicio de barbería';
    const precio = row.querySelector('.srv-precio').value.trim() || '$0';
    const tiempo = row.querySelector('.srv-tiempo').value.trim() || '30 min';
    if (!nombre) return;
    serviciosNuevos.push({ id, nombre, descripcion, precio, tiempo });
  });
  if (serviciosNuevos.length === 0) {
    alert('Debes tener al menos un servicio disponible.');
    if (btnGuardar) btnGuardar.textContent = 'Guardar cambios';
    return;
  }

  // Barberos
  const barberosNuevos = [];
  document.querySelectorAll('.admin-row-barbero').forEach(row => {
    const id = row.dataset.id ? Number(row.dataset.id) : null;
    const nombre = row.querySelector('.barbero-nombre').value.trim();
    const foto = row.dataset.foto || `https://i.pravatar.cc/150?u=${encodeURIComponent(nombre)}`;
    if (!nombre) return;
    barberosNuevos.push({ id, nombre, foto });
  });
  if (barberosNuevos.length === 0) {
    alert('Debes tener al menos un barbero disponible.');
    if (btnGuardar) btnGuardar.textContent = 'Guardar cambios';
    return;
  }

  const promesas = [];

  // 1. Config
  promesas.push(db.from('config').upsert({
    id: 1,
    nombre_barberia: nuevoNombre,
    telefono: nuevoTel,
    dias_abiertos: diasAbiertos,
    horas_manana: horasManana,
    horas_tarde: horasTarde
  }));

  // 2. Servicios (eliminar quitados, insertar nuevos y actualizar existentes en paralelo)
  const prevServIds = SERVICIOS.map(s => s.id);
  const mantenerServIds = serviciosNuevos.filter(s => s.id).map(s => s.id);
  const borrarServIds = prevServIds.filter(id => !mantenerServIds.includes(id));

  if (borrarServIds.length > 0) {
    promesas.push(db.from('servicios').delete().in('id', borrarServIds));
  }
  const insertServ = serviciosNuevos.filter(s => !s.id).map(s => ({
    nombre: s.nombre, descripcion: s.descripcion, precio: s.precio, tiempo: s.tiempo
  }));
  if (insertServ.length > 0) {
    promesas.push(db.from('servicios').insert(insertServ));
  }
  serviciosNuevos.filter(s => s.id).forEach(s => {
    promesas.push(db.from('servicios').update({
      nombre: s.nombre, descripcion: s.descripcion, precio: s.precio, tiempo: s.tiempo
    }).eq('id', s.id));
  });

  // 3. Barberos (igual, en paralelo)
  const prevBarbIds = BARBEROS.map(b => b.id);
  const mantenerBarbIds = barberosNuevos.filter(b => b.id).map(b => b.id);
  const borrarBarbIds = prevBarbIds.filter(id => !mantenerBarbIds.includes(id));

  if (borrarBarbIds.length > 0) {
    promesas.push(db.from('barberos').delete().in('id', borrarBarbIds));
  }
  const insertBarb = barberosNuevos.filter(b => !b.id).map(b => ({
    nombre: b.nombre, foto: b.foto
  }));
  if (insertBarb.length > 0) {
    promesas.push(db.from('barberos').insert(insertBarb));
  }
  barberosNuevos.filter(b => b.id).forEach(b => {
    promesas.push(db.from('barberos').update({
      nombre: b.nombre, foto: b.foto
    }).eq('id', b.id));
  });

  try {
    await Promise.all(promesas);
    await cargarTodoDeSupabase();
    guardarCacheLocal();
    cerrarAdmin();
    alert('Cambios guardados en la nube.');
  } catch (err) {
    console.error('Error guardando cambios:', err);
    alert('Hubo un error al guardar. Revisa tu conexión e intenta de nuevo.');
    if (btnGuardar) btnGuardar.textContent = 'Guardar cambios';
  }
};

// ================= LOGIN DUEÑO (admin / admin) =================
window.solicitarAccesoAdmin = () => {
  const existente = document.getElementById('loginOverlay');
  if (existente) existente.remove();

  const loginOverlay = document.createElement('div');
  loginOverlay.id = 'loginOverlay';
  loginOverlay.className = 'admin-overlay';

  loginOverlay.innerHTML = `
    <div class="login-box">
      <h2>Acceso Dueño</h2>
      <p>Ingresa tus credenciales para administrar DUKAGENDA</p>

      <div class="admin-field" style="text-align:left;">
        <label>Usuario</label>
        <input id="loginUser" class="admin-input" type="text" autocomplete="off">
      </div>

      <div class="admin-field" style="text-align:left;">
        <label>Contraseña</label>
        <input id="loginPass" class="admin-input" type="password">
      </div>

      <div id="loginError" class="login-error"></div>

      <button type="button" class="btn-principal" onclick="validarLoginAdmin()" style="margin-top:6px;">
        <span>Entrar al panel</span>
        <span>→</span>
      </button>

      <button type="button" class="btn-volver" onclick="cerrarLoginAdmin()">Cancelar</button>
    </div>
  `;

  document.body.appendChild(loginOverlay);

  setTimeout(() => {
    const userInput = document.getElementById('loginUser');
    if (userInput) userInput.focus();
    const passInput = document.getElementById('loginPass');
    if (passInput) {
      passInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') window.validarLoginAdmin();
      });
    }
  }, 50);
};

window.validarLoginAdmin = () => {
  const user = document.getElementById('loginUser')?.value.trim();
  const pass = document.getElementById('loginPass')?.value.trim();
  const errorEl = document.getElementById('loginError');

  if (user === 'admin' && pass === 'admin') {
    window.cerrarLoginAdmin();
    construirPanelAdmin();
  } else {
    if (errorEl) errorEl.textContent = 'Usuario o contraseña incorrectos.';
  }
};

window.cerrarLoginAdmin = () => {
  const overlay = document.getElementById('loginOverlay');
  if (overlay) overlay.remove();
};

window.abrirAdmin = () => {
  window.solicitarAccesoAdmin();
};

// ================= INICIO =================
asegurarBotonAdmin();
cargarCacheLocal();
render(); // Pinta de inmediato desde caché/valores base
cargarTodoDeSupabase(); // Sincroniza en segundo plano