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
import { inicializarHistorial, cargarHistorial } from "./modules/historial.js";

window.addEventListener("online", () => {
  state.isOnline = true;
  actualizarEstadoRed();
  sincronizarColaOffline(cargarDatosMaestros);
});

window.addEventListener("offline", () => {
  state.isOnline = false;
  actualizarEstadoRed();
});

const btnSync = document.getElementById("btn-sync");
if (btnSync) {
  btnSync.addEventListener("click", () =>
    sincronizarColaOffline(cargarDatosMaestros),
  );
}

// Iniciar sesión con PIN (Solo ADMIN e INGE_CAMPO)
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

  try {
    inicializarSupervision(cargarDatosMaestros);
  } catch (e) {
    console.error("Error supervision:", e);
  }
  try {
    inicializarProgramacion(cargarDatosMaestros);
  } catch (e) {
    console.error("Error programacion:", e);
  }
  try {
    inicializarCatalogos(cargarDatosMaestros);
  } catch (e) {
    console.error("Error catalogos:", e);
  }
  try {
    inicializarHistorial();
  } catch (e) {
    console.error("Error historial:", e);
  }

  await cargarDatosMaestros();
}

async function cargarDatosMaestros() {
  try {
    // 1. Cargar ranchos primero para garantizar que el filtro superior siempre funcione
    const resRanchos = await supabase
      .from("ranchos")
      .select("*")
      .eq("activo", true);
    if (resRanchos.error) {
      alert("Error cargando ranchos: " + resRanchos.error.message);
    }
    state.ranchos = resRanchos.data || [];

    const filterRancho = document.getElementById("select-rancho-filter");
    if (filterRancho) {
      filterRancho.innerHTML =
        '<option value="TODOS">Todos los Ranchos</option>' +
        state.ranchos
          .map((r) => `<option value="${r.id_rancho}">${r.nombre}</option>`)
          .join("");
      filterRancho.value = state.selectedRancho || "TODOS";
    }

    // 2. Cargar el resto de catálogos y movimientos
    const [
      tablas,
      ciclos,
      manejos,
      flota,
      implementos,
      ordenes,
      usuarios,
      cortes,
    ] = await Promise.all([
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
      supabase
        .from("cosechas_cortes")
        .select("*")
        .order("numero_corte", { ascending: true }),
    ]);

    state.tablas = tablas && tablas.data ? tablas.data : [];
    state.ciclos = ciclos && ciclos.data ? ciclos.data : [];
    state.manejos = manejos && manejos.data ? manejos.data : [];
    state.tractores = flota && flota.data ? flota.data : [];
    state.implementos = implementos && implementos.data ? implementos.data : [];
    state.ordenes = ordenes && ordenes.data ? ordenes.data : [];
    state.usuarios = usuarios && usuarios.data ? usuarios.data : [];
    state.cortes = cortes && cortes.data ? cortes.data : [];

    llenarSelectoresProgramacion();
    llenarSelectoresCatalogos();
    renderizarOrdenesInge();
    renderizarFlota();
    renderizarTablasVisual();
    cargarHistorial();
  } catch (err) {
    console.error("Error general en cargarDatosMaestros:", err);
    alert("Error de carga en AgroPlan: " + err.message);
  }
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
    const target = document.getElementById(btn.dataset.tab);
    if (target) target.style.display = "block";
    if (btn.dataset.tab === "tab-historial") {
      cargarHistorial();
    }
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
    cargarHistorial();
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
// Auto-actualización de la PWA cuando subes cambios nuevos a Git
if ("serviceWorker" in navigator) {
  let refrescando = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refrescando) return;
    refrescando = true;
    window.location.reload();
  });

  navigator.serviceWorker.register("./sw.js").then((reg) => {
    // Revisar actualizaciones al abrir y cada vez que el usuario vuelve a la app
    reg.update();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        reg.update();
      }
    });
  });
}
