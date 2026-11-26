import { state } from "../config.js";
import { supabase } from "../supabaseClient.js";

let historialCargado = [];

export function inicializarHistorial() {
  const hoy = new Date();
  const hace30Dias = new Date();
  hace30Dias.setDate(hoy.getDate() - 30);

  const inputDesde = document.getElementById("hist-fecha-desde");
  const inputHasta = document.getElementById("hist-fecha-hasta");
  if (inputDesde && !inputDesde.value)
    inputDesde.value = hace30Dias.toISOString().split("T")[0];
  if (inputHasta && !inputHasta.value)
    inputHasta.value = hoy.toISOString().split("T")[0];

  const btnFiltrar = document.getElementById("btn-filtrar-historial");
  if (btnFiltrar) {
    btnFiltrar.addEventListener("click", () => cargarHistorial());
  }

  const btnExportar = document.getElementById("btn-exportar-csv");
  if (btnExportar) {
    btnExportar.addEventListener("click", () => exportarHistorialCSV());
  }
}

export async function cargarHistorial() {
  const cont = document.getElementById("lista-historial");
  const resumenCont = document.getElementById("resumen-historial");
  if (!cont) return;

  const desde = document.getElementById("hist-fecha-desde").value;
  const hasta = document.getElementById("hist-fecha-hasta").value;

  let query = supabase
    .from("ordenes_trabajo")
    .select(
      `
            *,
            catalogo_manejos(nombre_manejo),
            cultivos_ciclos(cultivo, tablas_agricolas(nombre_tabla, id_rancho, ranchos(nombre))),
            tractores(modelo),
            implementos(nombre)
        `,
    )
    .eq("estatus", "terminada")
    .order("fecha_fin_real", { ascending: false });

  if (desde) query = query.gte("fecha_programada", desde);
  if (hasta) query = query.lte("fecha_programada", hasta);

  const { data, error } = await query;

  if (error) {
    cont.innerHTML = `<div class="card"><p>Error al cargar historial: ${error.message}</p></div>`;
    return;
  }

  historialCargado = (data || []).filter((ot) => {
    if (state.selectedRancho === "TODOS") return true;
    const idRancho =
      ot.cultivos_ciclos && ot.cultivos_ciclos.tablas_agricolas
        ? ot.cultivos_ciclos.tablas_agricolas.id_rancho
        : null;
    return String(idRancho) === String(state.selectedRancho);
  });

  const totalHa = historialCargado.reduce(
    (acc, ot) => acc + Number(ot.hectareas_trabajadas || 0),
    0,
  );

  if (resumenCont) {
    resumenCont.innerHTML = `
            <div class="card" style="padding: 12px 16px; background: var(--primary-soft); border-color: var(--primary-mid);">
                <strong style="color: var(--primary);">
                    ✅ ${historialCargado.length} labor(es) terminada(s) · 📐 ${totalHa.toFixed(1)} hectáreas totales
                </strong>
            </div>
        `;
  }

  if (historialCargado.length === 0) {
    cont.innerHTML =
      '<div class="card"><p>No hay labores terminadas en el rango seleccionado.</p></div>';
    return;
  }

  cont.innerHTML = historialCargado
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
        : "Labor";
      const tractor = ot.tractores
        ? `${ot.id_tractor} (${ot.tractores.modelo})`
        : ot.id_tractor || "N/A";
      const operadorObj = (state.usuarios || []).find(
        (u) => String(u.id_usuario) === String(ot.id_operador),
      );
      const operadorNombre = operadorObj ? operadorObj.nombre : "Sin asignar";

      const fechaCierre = ot.fecha_fin_real
        ? new Date(ot.fecha_fin_real).toLocaleDateString("es-MX", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })
        : ot.fecha_programada;

      return `
            <div class="card" style="border-left: 5px solid #0f3d3c;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                    <span class="badge" style="background: #ccfbf1; color: #0f3d3c;">
                        OT #${ot.id_ot} · TERMINADA
                    </span>
                    <small style="color: #64748b; font-weight: 700;">🏁 ${fechaCierre}</small>
                </div>

                <strong style="font-size: 1.02rem; display: block; margin-bottom: 4px;">${labor}</strong>
                <p style="color: #0f3d3c; font-weight: 700; margin-bottom: 4px;">
                    📍 ${rancho} — ${tabla} (${cultivo})
                </p>
                <p style="font-size: 0.85rem; color: #334155;">
                    📐 <strong>Avance:</strong> ${ot.hectareas_trabajadas || 0} ha (de ${ot.hectareas_programadas || 0} prog.)<br/>
                    🚜 <strong>Tractor:</strong> ${tractor} | 👷 <strong>Operador:</strong> ${operadorNombre}
                    ${ot.observaciones_inge ? `<br/>📝 <em>"${ot.observaciones_inge}"</em>` : ""}
                </p>
            </div>
        `;
    })
    .join("");
}

function exportarHistorialCSV() {
  if (historialCargado.length === 0) {
    return alert("No hay registros en pantalla para exportar.");
  }

  const encabezados = [
    "Folio OT",
    "Fecha Programada",
    "Fecha Cierre",
    "Rancho",
    "Tabla",
    "Cultivo",
    "Labor Agronomica",
    "Ha Programadas",
    "Ha Trabajadas",
    "Tractor",
    "Implemento",
    "Operador",
    "Observaciones Inge",
  ];

  const filas = historialCargado.map((ot) => {
    const tablaObj =
      ot.cultivos_ciclos && ot.cultivos_ciclos.tablas_agricolas
        ? ot.cultivos_ciclos.tablas_agricolas
        : null;
    const rancho = tablaObj && tablaObj.ranchos ? tablaObj.ranchos.nombre : "";
    const tabla = tablaObj ? tablaObj.nombre_tabla : "";
    const cultivo = ot.cultivos_ciclos ? ot.cultivos_ciclos.cultivo : "";
    const labor = ot.catalogo_manejos ? ot.catalogo_manejos.nombre_manejo : "";
    const implemento = ot.implementos ? ot.implementos.nombre : "";
    const operadorObj = (state.usuarios || []).find(
      (u) => String(u.id_usuario) === String(ot.id_operador),
    );
    const operador = operadorObj ? operadorObj.nombre : "";
    const fechaCierre = ot.fecha_fin_real
      ? ot.fecha_fin_real.split("T")[0]
      : "";

    return [
      ot.id_ot,
      ot.fecha_programada,
      fechaCierre,
      rancho,
      tabla,
      cultivo,
      labor,
      ot.hectareas_programadas || 0,
      ot.hectareas_trabajadas || 0,
      ot.id_tractor || "",
      implemento,
      operador,
      (ot.observaciones_inge || "").replace(/[\r\n]+/g, " "),
    ]
      .map((val) => `"${String(val).replace(/"/g, '""')}"`)
      .join(",");
  });

  const csvContenido = "\uFEFF" + [encabezados.join(","), ...filas].join("\n");
  const blob = new Blob([csvContenido], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `AgroPlan_Historial_${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
