import { OFFLINE_QUEUE_KEY, state } from "../config.js";
import { supabase, actualizarEstadoRed } from "../supabaseClient.js";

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

export function renderizarOrdenesInge() {
  const cont = document.getElementById("lista-ot-inge");
  if (!cont) return;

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
      '<div class="card"><p>No hay Órdenes de Trabajo pendientes en este rancho.</p></div>';
    return;
  }

  cont.innerHTML = filtradas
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
