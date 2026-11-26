import { OFFLINE_QUEUE_KEY, state } from "../config.js";
import { supabase, actualizarEstadoRed } from "../supabaseClient.js";
import { obtenerEstadoCorteAlfalfa } from "./catalogos.js";

let ordenActual = null;
let recargarCallback = null;

export function inicializarSupervision(onRecargar) {
  recargarCallback = onRecargar;

  document.getElementById("btn-cerrar-modal").addEventListener("click", () => {
    document.getElementById("modal-checklist").style.display = "none";
    ordenActual = null;
  });

  // 1. Validar Supervisión (deja la OT activa en 'supervisada')
  document
    .getElementById("btn-guardar-supervision")
    .addEventListener("click", async () => {
      await guardarAccionInge("supervisada");
    });

  // 2. Cerrar Labor definitivamente (pasa a 'terminada' con fecha_fin_real y hectareas_trabajadas)
  const btnCerrarOt = document.getElementById("btn-cerrar-ot");
  if (btnCerrarOt) {
    btnCerrarOt.addEventListener("click", async () => {
      await guardarAccionInge("terminada");
    });
  }

  // 3. Reportar Falla directo a AgroFleet QR
  document
    .getElementById("btn-reportar-falla")
    .addEventListener("click", () => {
      if (!ordenActual) return;

      const descripcionFalla = document.getElementById("inge-obs").value.trim();
      if (!descripcionFalla) {
        return alert(
          'Escribe en "Observaciones de Campo" qué falla presenta el tractor o implemento antes de enviarlo a taller.',
        );
      }

      const ranchoNombre =
        ordenActual.cultivos_ciclos &&
        ordenActual.cultivos_ciclos.tablas_agricolas &&
        ordenActual.cultivos_ciclos.tablas_agricolas.ranchos
          ? ordenActual.cultivos_ciclos.tablas_agricolas.ranchos.nombre
          : "";

      const params = new URLSearchParams({
        origen: "AgroPlan",
        id_ot: ordenActual.id_ot,
        tractor: ordenActual.id_tractor || "",
        implemento: ordenActual.id_implemento || "",
        rancho: ranchoNombre,
        reporta:
          state.currentUser && state.currentUser.nombre
            ? state.currentUser.nombre
            : "Inge Campo",
        falla: descripcionFalla,
      });

      const urlAgroFleet = `../agrofleet-qr/index.html?${params.toString()}`;
      window.open(urlAgroFleet, "_blank");
    });
}

async function guardarAccionInge(nuevoEstatus) {
  if (!ordenActual) return;

  const checkboxes = document.querySelectorAll(
    '#checklist-items input[type="checkbox"]',
  );
  const checklistResultado = {};
  checkboxes.forEach((cb) => {
    checklistResultado[cb.dataset.item] = cb.checked;
  });

  const obs = document.getElementById("inge-obs").value.trim();
  const inputHa = document.getElementById("inge-ha-trabajadas");
  const haTrabajadasVal = inputHa ? parseFloat(inputHa.value) : NaN;

  if (
    nuevoEstatus === "terminada" &&
    (isNaN(haTrabajadasVal) || haTrabajadasVal <= 0)
  ) {
    return alert("Para cerrar la labor, captura las Hectáreas Trabajadas.");
  }

  const payload = {
    estatus: nuevoEstatus,
    checklist_resultado: checklistResultado,
    observaciones_inge: obs || null,
    id_supervisor:
      state.currentUser && state.currentUser.id_usuario
        ? state.currentUser.id_usuario
        : null,
  };

  if (nuevoEstatus === "terminada") {
    payload.fecha_fin_real = new Date().toISOString();
    payload.hectareas_trabajadas = haTrabajadasVal;
  }

  if (state.isOnline) {
    const { error } = await supabase
      .from("ordenes_trabajo")
      .update(payload)
      .eq("id_ot", ordenActual.id_ot);

    if (error) {
      return alert("Error al guardar en Supabase: " + error.message);
    }
  } else {
    state.offlineQueue.push({
      table: "ordenes_trabajo",
      action: "update",
      match: { id_ot: ordenActual.id_ot },
      data: payload,
    });
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(state.offlineQueue));
    actualizarEstadoRed();
    alert(
      "Sin conexión: registro guardado localmente. Se sincronizará al volver a tener internet.",
    );
  }

  document.getElementById("modal-checklist").style.display = "none";
  ordenActual = null;
  if (recargarCallback) await recargarCallback();
}

function construirBannerAlertasAlfalfa() {
  const tablasFiltradas = (state.tablas || []).filter(
    (t) =>
      state.selectedRancho === "TODOS" || t.id_rancho === state.selectedRancho,
  );

  const alertas = [];

  tablasFiltradas.forEach((t) => {
    const ciclo = (state.ciclos || []).find((c) => c.id_tabla === t.id_tabla);
    if (!ciclo || !ciclo.cultivo.toLowerCase().includes("alfalfa")) return;

    const cortesCiclo = (state.cortes || [])
      .filter((ct) => String(ct.id_ciclo) === String(ciclo.id_ciclo))
      .sort((a, b) => new Date(b.fecha_corte) - new Date(a.fecha_corte));

    const semaforo = obtenerEstadoCorteAlfalfa(ciclo, cortesCiclo);
    if (
      semaforo &&
      (semaforo.nivel === "ROJO" || semaforo.nivel === "AMARILLO")
    ) {
      const ranchoNombre =
        t.ranchos && t.ranchos.nombre ? t.ranchos.nombre : t.id_rancho;
      alertas.push({
        id_tabla: t.id_tabla,
        ranchoNombre,
        nombre_tabla: t.nombre_tabla,
        hectareas: t.hectareas,
        semaforo,
      });
    }
  });

  if (alertas.length === 0) return "";

  // Ordenar primero las rojas (más días)
  alertas.sort((a, b) => b.semaforo.dias - a.semaforo.dias);

  const hayRojas = alertas.some((a) => a.semaforo.nivel === "ROJO");
  const bordeColor = hayRojas ? "#dc2626" : "#eab308";
  const fondoBanner = hayRojas ? "#fef2f2" : "#fefce8";
  const abrirPorDefecto = state.selectedRancho !== "TODOS" ? "open" : "";

  return `
    <details ${abrirPorDefecto} class="card" style="background: ${fondoBanner}; border: 1.5px solid ${bordeColor}; border-left: 6px solid ${bordeColor}; padding: 12px 16px;">
      <summary style="cursor: pointer; list-style: none; display: flex; justify-content: space-between; align-items: center; color: ${hayRojas ? "#991b1b" : "#854d0e"}; font-weight: 800; font-size: 0.94rem;">
        <span>🌾 Alertas de Corte en Alfalfa (${alertas.length})</span>
        <span style="font-size: 0.78rem; background: #ffffff; padding: 3px 9px; border-radius: 999px; border: 1px solid ${bordeColor};">
          Ver / Ocultar ▾
        </span>
      </summary>
      <div style="display: flex; flex-direction: column; gap: 6px; margin-top: 10px;">
        ${alertas
          .map(
            (a) => `
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; background: #ffffff; padding: 8px 10px; border-radius: 10px; border: 1px solid ${a.semaforo.border};">
            <div style="font-size: 0.82rem;">
              <strong style="color: #0f172a;">${a.ranchoNombre} — ${a.nombre_tabla}</strong> (${a.hectareas} ha)
              <div style="color: ${a.semaforo.color}; font-weight: 800; margin-top: 2px;">${a.semaforo.texto}</div>
            </div>
            <button class="btn-secondary btn-ir-corte-alerta" data-id="${a.id_tabla}" style="width: auto; min-height: 34px; margin-top: 0; padding: 5px 10px; font-size: 0.78rem; white-space: nowrap;">
              🌾 Cortar
            </button>
          </div>
        `,
          )
          .join("")}
      </div>
    </details>
  `;
}

export function renderizarOrdenesInge() {
  const cont = document.getElementById("lista-ot-inge");
  if (!cont) return;

  const bannerAlertasHtml = construirBannerAlertasAlfalfa();

  const filtradas = (state.ordenes || []).filter((ot) => {
    if (state.selectedRancho === "TODOS") return true;
    const idRancho =
      ot.cultivos_ciclos && ot.cultivos_ciclos.tablas_agricolas
        ? ot.cultivos_ciclos.tablas_agricolas.id_rancho
        : null;
    return String(idRancho) === String(state.selectedRancho);
  });

  if (filtradas.length === 0) {
    cont.innerHTML =
      bannerAlertasHtml +
      '<div class="card"><p>No hay Órdenes de Trabajo pendientes en este rancho.</p></div>';
    enlazarBotonesCorteAlerta(cont);
    return;
  }

  const tarjetasOtHtml = filtradas
    .map((ot) => {
      const tablaObj =
        ot.cultivos_ciclos && ot.cultivos_ciclos.tablas_agricolas
          ? ot.cultivos_ciclos.tablas_agricolas
          : null;
      const rancho =
        tablaObj && tablaObj.ranchos ? tablaObj.ranchos.nombre : "";
      const tabla = tablaObj ? tablaObj.nombre_tabla : "";
      const cultivo = ot.cultivos_ciclos ? ot.cultivos_ciclos.cultivo : "";
      const labor = ot.catalogo_manejos
        ? ot.catalogo_manejos.nombre_manejo
        : "Labor Agronómica";
      const tractor = ot.tractores
        ? `${ot.id_tractor} (${ot.tractores.modelo})`
        : ot.id_tractor;
      const implemento = ot.implementos
        ? ot.implementos.nombre
        : "Autopropulsada / Sin imp.";
      const operadorObj = (state.usuarios || []).find(
        (u) => String(u.id_usuario) === String(ot.id_operador),
      );
      const operadorNombre = operadorObj ? operadorObj.nombre : "Sin operador";

      const esSupervisada = ot.estatus === "supervisada";
      const colorBorde = esSupervisada ? "#eab308" : "#166534";
      const badgeBg = esSupervisada ? "#fef08a" : "#dcfce7";
      const badgeColor = esSupervisada ? "#854d0e" : "#166534";

      return `
            <div class="card" style="border-left: 5px solid ${colorBorde};">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                    <span class="badge" style="background: ${badgeBg}; color: ${badgeColor};">
                        ${ot.estatus.toUpperCase()} — OT #${ot.id_ot}
                    </span>
                    <small style="color: #64748b; font-weight: 700;">📅 ${ot.fecha_programada}</small>
                </div>

                <strong style="font-size: 1.05rem; display: block; margin-bottom: 4px;">${labor}</strong>
                <p style="color: #0f3d24; font-weight: 700; margin-bottom: 6px;">
                    📍 ${rancho} — ${tabla} (${cultivo})
                </p>
                <p style="font-size: 0.86rem; color: #334155;">
                    🚜 <strong>Equipo:</strong> ${tractor} | ⚙️ ${implemento}<br/>
                    👷 <strong>Operador:</strong> ${operadorNombre}
                </p>

                <button class="btn-primary btn-abrir-sup" data-id="${ot.id_ot}">
                    📋 Supervisar / Cerrar Labor
                </button>
            </div>
        `;
    })
    .join("");

  cont.innerHTML = bannerAlertasHtml + tarjetasOtHtml;

  enlazarBotonesCorteAlerta(cont);

  cont.querySelectorAll(".btn-abrir-sup").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idOt = btn.dataset.id;
      ordenActual = filtradas.find((o) => String(o.id_ot) === String(idOt));
      if (!ordenActual) return;

      const tablaObj =
        ordenActual.cultivos_ciclos &&
        ordenActual.cultivos_ciclos.tablas_agricolas
          ? ordenActual.cultivos_ciclos.tablas_agricolas
          : null;
      const rancho =
        tablaObj && tablaObj.ranchos ? tablaObj.ranchos.nombre : "";
      const tabla = tablaObj ? tablaObj.nombre_tabla : "";
      const haProg =
        ordenActual.hectareas_programadas ||
        (tablaObj ? tablaObj.hectareas : "") ||
        "";
      const labor = ordenActual.catalogo_manejos
        ? ordenActual.catalogo_manejos.nombre_manejo
        : "";

      document.getElementById("modal-ot-titulo").textContent =
        `OT #${ordenActual.id_ot} — ${labor}`;
      document.getElementById("modal-ot-detalle").textContent =
        `${rancho} · ${tabla} (${haProg} ha prog.)`;

      const items =
        ordenActual.catalogo_manejos &&
        ordenActual.catalogo_manejos.checklist_default
          ? ordenActual.catalogo_manejos.checklist_default
          : [
              "Calibración y estado de implemento OK",
              "Humedad de suelo adecuada",
              "Profundidad / altura de trabajo correcta",
            ];
      const guardados = ordenActual.checklist_resultado || {};

      document.getElementById("checklist-items").innerHTML = items
        .map(
          (item) => `
                <label>
                    <input type="checkbox" data-item="${item}" ${guardados[item] ? "checked" : ""} />
                    ${item}
                </label>
            `,
        )
        .join("");

      document.getElementById("inge-obs").value =
        ordenActual.observaciones_inge || "";
      const inputHa = document.getElementById("inge-ha-trabajadas");
      if (inputHa)
        inputHa.value = ordenActual.hectareas_trabajadas || haProg || "";

      document.getElementById("modal-checklist").style.display = "flex";
    });
  });
}

function enlazarBotonesCorteAlerta(cont) {
  cont.querySelectorAll(".btn-ir-corte-alerta").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id_tabla = btn.dataset.id;
      const tabla = (state.tablas || []).find((t) => t.id_tabla === id_tabla);
      const ciclo = (state.ciclos || []).find((c) => c.id_tabla === id_tabla);
      if (!tabla || !ciclo) return;

      const ranchoNombre =
        tabla.ranchos && tabla.ranchos.nombre
          ? tabla.ranchos.nombre
          : tabla.id_rancho;

      const cortesPrevios = (state.cortes || [])
        .filter((ct) => String(ct.id_ciclo) === String(ciclo.id_ciclo))
        .sort((a, b) => a.numero_corte - b.numero_corte);

      const siguienteCorte =
        cortesPrevios.length > 0
          ? Math.max(...cortesPrevios.map((c) => Number(c.numero_corte))) + 1
          : 1;

      document.getElementById("corte-ciclo-id").value = ciclo.id_ciclo;
      document.getElementById("corte-tabla-ha").value = tabla.hectareas || 0;
      document.getElementById("corte-tabla-titulo").textContent =
        `🌾 ${ranchoNombre} — ${tabla.nombre_tabla}`;
      document.getElementById("corte-tabla-subtitulo").textContent =
        `Cultivo: ${ciclo.cultivo} · Superficie: ${tabla.hectareas} ha`;

      document.getElementById("corte-numero").value = siguienteCorte;
      document.getElementById("corte-fecha").value = new Date()
        .toISOString()
        .split("T")[0];
      document.getElementById("corte-unidad").value = "Pacas";
      document.getElementById("corte-cantidad").value = "";
      document.getElementById("corte-humedad").value = "";
      document.getElementById("corte-obs").value = "";

      const histBox = document.getElementById("corte-historial-previo");
      if (cortesPrevios.length === 0) {
        histBox.innerHTML =
          "<span>Sin cortes registrados aún en este ciclo.</span>";
      } else {
        histBox.innerHTML =
          "<strong>Cortes previos de este ciclo:</strong>" +
          cortesPrevios
            .map((ct) => {
              const rend =
                Number(tabla.hectareas) > 0
                  ? ` (${(Number(ct.cantidad_total) / Number(tabla.hectareas)).toFixed(1)}/ha)`
                  : "";
              return `<div>• Corte #${ct.numero_corte} (${ct.fecha_corte}): <strong>${ct.cantidad_total} ${ct.unidad_medida}</strong>${rend}</div>`;
            })
            .join("");
      }

      document.getElementById("modal-corte-tabla").style.display = "flex";
    });
  });
}
