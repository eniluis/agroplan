import { OFFLINE_QUEUE_KEY, SESSION_KEY, state } from "./config.js";
import {
  supabase,
  actualizarEstadoRed,
  sincronizarColaOffline,
} from "./supabaseClient.js";
import {
  inicializarSupervision,
  renderizarOrdenesInge,
} from "./modules/supervision.js";
import {
  inicializarProgramacion,
  llenarSelectoresProgramacion,
} from "./modules/programacion.js";
import {
  inicializarCatalogos,
  llenarSelectoresCatalogos,
  renderizarTablasVisual,
} from "./modules/catalogos.js";
import { renderizarFlota } from "./modules/flota.js";

window.addEventListener("online", () => {
  state.isOnline = true;
  actualizarEstadoRed();
  sincronizarColaOffline(cargarDatosMaestros);
});

window.addEventListener("offline", () => {
  state.isOnline = false;
  actualizarEstadoRed();
});

document
  .getElementById("btn-sync")
  .addEventListener("click", () => sincronizarColaOffline(cargarDatosMaestros));

// Iniciar sesión con PIN
document.getElementById("btn-login").addEventListener("click", async () => {
  const pin = document.getElementById("pin-input").value.trim();
  if (!pin) return alert("Ingresa tu PIN");

  const { data, error } = await supabase
    .from("usuarios_roles")
    .select("*")
    .eq("pin", pin)
    .eq("activo", true)
    .in("rol", ["ADMIN", "INGE_CAMPO"])
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return alert(
      "Acceso denegado: PIN incorrecto o sin permisos para AgroPlan.",
    );
  }

  state.currentUser = data;
  localStorage.setItem(SESSION_KEY, JSON.stringify(data));
  document.getElementById("pin-input").value = "";
  iniciarApp();
});

// Cerrar sesión manualmente
const btnLogout = document.getElementById("btn-logout");
if (btnLogout) {
  btnLogout.addEventListener("click", () => {
    localStorage.removeItem(SESSION_KEY);
    state.currentUser = null;
    document.getElementById("app-screen").style.display = "none";
    document.getElementById("login-screen").style.display = "block";
  });
}

async function iniciarApp() {
  document.getElementById("login-screen").style.display = "none";
  document.getElementById("app-screen").style.display = "block";
  document.getElementById("user-badge").textContent =
    `${state.currentUser.nombre} (${state.currentUser.rol})`;
  state.offlineQueue = JSON.parse(
    localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]",
  );
  actualizarEstadoRed();

  inicializarSupervision(cargarDatosMaestros);
  inicializarProgramacion(cargarDatosMaestros);
  inicializarCatalogos(cargarDatosMaestros);

  await cargarDatosMaestros();
}

async function cargarDatosMaestros() {
  const [
    ranchos,
    tablas,
    ciclos,
    manejos,
    flota,
    implementos,
    ordenes,
    usuarios,
  ] = await Promise.all([
    supabase.from("ranchos").select("*").eq("activo", true),
    supabase
      .from("tablas_agricolas")
      .select("*, ranchos(nombre)")
      .eq("activo", true),
    supabase
      .from("cultivos_ciclos")
      .select(
        "*, tablas_agricolas(nombre_tabla, hectareas, id_rancho, ranchos(nombre))",
      )
      .eq("estatus", "activo"),
    supabase
      .from("catalogo_manejos")
      .select("*")
      .eq("activo", true)
      .order("id_manejo"),
    supabase.from("v_estado_flota_agricola").select("*"),
    supabase
      .from("implementos")
      .select("*")
      .eq("estatus_operativo", "disponible"),
    supabase
      .from("ordenes_trabajo")
      .select(
        `
            *,
            catalogo_manejos(nombre_manejo, checklist_default),
            cultivos_ciclos(cultivo, tablas_agricolas(nombre_tabla, id_rancho, ranchos(nombre))),
            tractores(modelo, serie),
            implementos(nombre, numero_serie)
        `,
      )
      .in("estatus", ["programada", "en_proceso", "supervisada"])
      .order("fecha_programada"),
    supabase
      .from("usuarios_roles")
      .select("id_usuario, nombre, rol")
      .eq("activo", true)
      .in("rol", ["OPERADOR_CAMPO", "INGE_CAMPO", "ADMIN"])
      .order("nombre"),
  ]);

  state.ranchos = ranchos.data || [];
  state.tablas = tablas.data || [];
  state.ciclos = ciclos.data || [];
  state.manejos = manejos.data || [];
  state.tractores = flota.data || [];
  state.implementos = implementos.data || [];
  state.ordenes = ordenes.data || [];
  state.usuarios = usuarios.data || [];

  const filterRancho = document.getElementById("select-rancho-filter");
  filterRancho.innerHTML =
    '<option value="TODOS">Todos los Ranchos</option>' +
    state.ranchos
      .map((r) => `<option value="${r.id_rancho}">${r.nombre}</option>`)
      .join("");
  filterRancho.value = state.selectedRancho;

  llenarSelectoresProgramacion();
  llenarSelectoresCatalogos();
  renderizarOrdenesInge();
  renderizarFlota();
  renderizarTablasVisual();
}

// Navegación de pestañas
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document
      .querySelectorAll(".tab-btn")
      .forEach((b) => b.classList.remove("active"));
    document
      .querySelectorAll(".tab-content")
      .forEach((c) => (c.style.display = "none"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).style.display = "block";
  });
});

// Filtro global de Rancho
document
  .getElementById("select-rancho-filter")
  .addEventListener("change", (e) => {
    state.selectedRancho = e.target.value;
    renderizarOrdenesInge();
    llenarSelectoresProgramacion();
    renderizarFlota();
    renderizarTablasVisual();
  });

// Restaurar sesión guardada automáticamente al abrir la app
const sesionGuardada = localStorage.getItem(SESSION_KEY);
if (sesionGuardada) {
  try {
    const userObj = JSON.parse(sesionGuardada);
    if (userObj && ["ADMIN", "INGE_CAMPO"].includes(userObj.rol)) {
      state.currentUser = userObj;
      iniciarApp();
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch (e) {
    localStorage.removeItem(SESSION_KEY);
  }
}

// Instalación fácil de PWA en Android / Chrome / Edge / iOS
let deferredPrompt = null;
const btnInstall = document.getElementById("btn-install");

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (btnInstall) btnInstall.style.display = "inline-block";
});

const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone;
if (isIos && !isStandalone && btnInstall) {
  btnInstall.style.display = "inline-block";
}

if (btnInstall) {
  btnInstall.addEventListener("click", async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        btnInstall.style.display = "none";
      }
      deferredPrompt = null;
    } else if (isIos) {
      alert(
        'Para instalar AgroPlan en tu iPhone:\n1. Toca el botón Compartir (cuadro con flecha hacia arriba abajo en Safari).\n2. Selecciona "Agregar a inicio".',
      );
    }
  });
}

window.addEventListener("appinstalled", () => {
  if (btnInstall) btnInstall.style.display = "none";
  deferredPrompt = null;
});

// Registrar Service Worker
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
ñ;
