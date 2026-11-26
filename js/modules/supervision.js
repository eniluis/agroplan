import { state } from "../config.js";
import { supabase, encolarOffline } from "../supabaseClient.js";

export function renderizarOrdenesInge() {
  const cont = document.getElementById("lista-ot-inge");
  const filtradas = state.ordenes.filter((ot) => {
    const idRancho =
      ot.cultivos_ciclos && ot.cultivos_ciclos.tablas_agricolas
        ? ot.cultivos_ciclos.tablas_agricolas.id_rancho
        : null;
    return (
      state.selectedRancho === "TODOS" || idRancho === state.selectedRancho
    );
  });

  if (filtradas.length === 0) {
    cont.innerHTML =
      '<div class="card"><p>No hay labores programadas para este filtro.</p></div>';
    return;
  }

  cont.innerHTML = filtradas
    .map((ot) => {
      const tablaObj =
        ot.cultivos_ciclos && ot.cultivos_ciclos.tablas_agricolas
          ? ot.cultivos_ciclos.tablas_agricolas
          : {};
      const rancho = tablaObj.ranchos ? tablaObj.ranchos.nombre : "";
      const tabla = tablaObj.nombre_tabla || "";
      const cultivo = ot.cultivos_ciclos ? ot.cultivos_ciclos.cultivo : "";
      const labor = ot.catalogo_manejos
        ? ot.catalogo_manejos.nombre_manejo
        : "";
      const equipo = ot.tractores ? ot.tractores.modelo : "Sin tractor";
      const imp = ot.implementos
        ? ` + ${ot.implementos.nombre} (S/N: ${ot.implementos.numero_serie})`
        : "";

      return `
            <div class="card ot-card ${ot.estatus}">
                <small>📅 ${ot.fecha_programada} | <strong>${ot.estatus.toUpperCase()}</strong></small>
                <h3>${rancho} — ${tabla} (${cultivo})</h3>
                <p><strong>Labor:</strong> ${labor}</p>
                <p><strong>Equipo:</strong> ${equipo}${imp}</p>
                <button class="btn-primary" data-ot="${ot.id_ot}">🔍 Supervisar en Campo</button>
            </div>
        `;
    })
    .join("");

  cont.querySelectorAll("button[data-ot]").forEach((btn) => {
    btn.addEventListener("click", () =>
      abrirChecklist(parseInt(btn.dataset.ot)),
    );
  });
}

function abrirChecklist(idOt) {
  const ot = state.ordenes.find((o) => o.id_ot === idOt);
  state.activeOt = ot;
  const nombreManejo = ot.catalogo_manejos
    ? ot.catalogo_manejos.nombre_manejo
    : "";
  const nombreTabla =
    ot.cultivos_ciclos && ot.cultivos_ciclos.tablas_agricolas
      ? ot.cultivos_ciclos.tablas_agricolas.nombre_tabla
      : "";
  const modeloTractor = ot.tractores ? ot.tractores.modelo : "N/A";

  document.getElementById("modal-ot-titulo").textContent =
    `${nombreManejo} — ${nombreTabla}`;
  document.getElementById("modal-ot-detalle").textContent =
    `Equipo: ${modeloTractor} ${ot.implementos ? "+ " + ot.implementos.nombre : ""}`;

  const lista =
    ot.checklist_resultado && ot.checklist_resultado.length > 0
      ? ot.checklist_resultado
      : ot.catalogo_manejos && ot.catalogo_manejos.checklist_default
        ? ot.catalogo_manejos.checklist_default
        : [];

  document.getElementById("checklist-items").innerHTML = lista
    .map(
      (c, idx) => `
        <div class="check-row">
            <input type="checkbox" id="chk-${idx}" ${c.ok ? "checked" : ""}>
            <label for="chk-${idx}" style="margin:0;">${c.item}</label>
        </div>
    `,
    )
    .join("");

  document.getElementById("inge-obs").value = ot.observaciones_inge || "";
  document.getElementById("modal-checklist").style.display = "flex";
}

export function abrirReporteFallaEnAgroFleet({
  tractorId,
  rancho,
  descripcionFalla,
  otId,
  prioridad = "URGENTE",
}) {
  const baseUrl = "https://eniluis.github.io/agrofleet-qr/";
  const params = new URLSearchParams();

  params.set("screen", "report-fault");
  if (tractorId) params.set("tractor", String(tractorId).trim().toUpperCase());
  if (rancho) params.set("rancho", String(rancho).trim());
  if (descripcionFalla) params.set("falla", String(descripcionFalla).trim());
  if (otId !== undefined && otId !== null && otId !== "") {
    params.set("ot", String(otId));
  }
  if (prioridad)
    params.set("prioridad", String(prioridad).trim().toUpperCase());

  const targetUrl = `${baseUrl}?${params.toString()}`;
  window.open(targetUrl, "_blank", "noopener,noreferrer");
}

export function inicializarSupervision(recargarTodo) {
  document
    .getElementById("btn-guardar-supervision")
    .addEventListener("click", async () => {
      const ot = state.activeOt;
      const base =
        ot.checklist_resultado && ot.checklist_resultado.length > 0
          ? ot.checklist_resultado
          : ot.catalogo_manejos && ot.catalogo_manejos.checklist_default
            ? ot.catalogo_manejos.checklist_default
            : [];

      const resultado = base.map((c, idx) => ({
        item: c.item,
        ok: document.getElementById(`chk-${idx}`).checked,
      }));

      const payload = {
        estatus: "supervisada",
        checklist_resultado: resultado,
        observaciones_inge: document.getElementById("inge-obs").value.trim(),
        id_supervisor: state.currentUser.id_usuario,
      };

      if (state.isOnline) {
        await supabase
          .from("ordenes_trabajo")
          .update(payload)
          .eq("id_ot", ot.id_ot);
        await recargarTodo();
      } else {
        encolarOffline({
          tabla: "ordenes_trabajo",
          accion: "update",
          pk: "id_ot",
          id: ot.id_ot,
          payload,
        });
      }
      document.getElementById("modal-checklist").style.display = "none";
    });

  document
    .getElementById("btn-reportar-falla")
    .addEventListener("click", () => {
      const ot = state.activeOt;
      if (!ot) return;

      const obs =
        document.getElementById("inge-obs").value.trim() ||
        "Falla detectada en supervisión de campo";

      const tablaObj =
        ot.cultivos_ciclos && ot.cultivos_ciclos.tablas_agricolas
          ? ot.cultivos_ciclos.tablas_agricolas
          : {};
      const tablaNombre = tablaObj.nombre_tabla || "Sin tabla";
      const ranchoCodigo =
        tablaObj.id_rancho || (tablaObj.ranchos ? tablaObj.ranchos.nombre : "");
      const impDetalle = ot.implementos
        ? ` | Implemento: ${ot.implementos.nombre} (S/N: ${ot.implementos.numero_serie || "S/N"})`
        : "";

      abrirReporteFallaEnAgroFleet({
        tractorId: ot.id_tractor || "",
        rancho: ranchoCodigo,
        descripcionFalla: `[Supervisión Campo - ${tablaNombre}] ${obs}${impDetalle}`,
        otId: ot.id_ot,
        prioridad: "URGENTE",
      });

      document.getElementById("modal-checklist").style.display = "none";
    });

  document.getElementById("btn-cerrar-modal").addEventListener("click", () => {
    document.getElementById("modal-checklist").style.display = "none";
  });
}
