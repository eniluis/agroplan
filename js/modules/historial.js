import { state } from "../config.js";
import { supabase } from "../supabaseClient.js";

let historialLabores = [];
let historialCortes = [];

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

  const selectTipo = document.getElementById("hist-tipo-reporte");
  if (selectTipo) {
    selectTipo.addEventListener("change", () => cargarHistorial());
  }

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
  const tipoSelect = document.getElementById("hist-tipo-reporte");
  const tipo = tipoSelect ? tipoSelect.value : "LABORES";

  if (tipo === "CORTES") {
    await cargarHistorialCortes();
  } else {
    await cargarHistorialLabores();
  }
}

async function cargarHistorialLabores() {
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

  historialLabores = (data || []).filter((ot) => {
    if (state.selectedRancho === "TODOS") return true;
    const idRancho =
      ot.cultivos_ciclos && ot.cultivos_ciclos.tablas_agricolas
        ? ot.cultivos_ciclos.tablas_agricolas.id_rancho
        : null;
    return String(idRancho) === String(state.selectedRancho);
  });

  const totalHa = historialLabores.reduce(
    (acc, ot) => acc + Number(ot.hectareas_trabajadas || 0),
    0,
  );

  if (resumenCont) {
    resumenCont.innerHTML = `
            <div class="card" style="padding: 12px 16px; background: var(--primary-soft); border-color: var(--primary-mid);">
                <strong style="color: var(--primary);">
                    ✅ ${historialLabores.length} labor(es) terminada(s) · 📐 ${totalHa.toFixed(1)} hectáreas totales
                </strong>
            </div>
        `;
  }

  if (historialLabores.length === 0) {
    cont.innerHTML =
      '<div class="card"><p>No hay labores terminadas en el rango seleccionado.</p></div>';
    return;
  }

  cont.innerHTML = historialLabores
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

async function cargarHistorialCortes() {
  const cont = document.getElementById("lista-historial");
  const resumenCont = document.getElementById("resumen-historial");
  if (!cont) return;

  const desde = document.getElementById("hist-fecha-desde").value;
  const hasta = document.getElementById("hist-fecha-hasta").value;

  let query = supabase
    .from("cosechas_cortes")
    .select(
      `
            *,
            cultivos_ciclos(
                cultivo,
                tablas_agricolas(nombre_tabla, hectareas, id_rancho, ranchos(nombre))
            )
        `,
    )
    .order("fecha_corte", { ascending: false });

  if (desde) query = query.gte("fecha_corte", desde);
  if (hasta) query = query.lte("fecha_corte", hasta);

  const { data, error } = await query;

  if (error) {
    cont.innerHTML = `<div class="card"><p>Error al cargar cortes: ${error.message}</p></div>`;
    return;
  }

  historialCortes = (data || []).filter((ct) => {
    if (state.selectedRancho === "TODOS") return true;
    const idRancho =
      ct.cultivos_ciclos && ct.cultivos_ciclos.tablas_agricolas
        ? ct.cultivos_ciclos.tablas_agricolas.id_rancho
        : null;
    return String(idRancho) === String(state.selectedRancho);
  });

  // Agrupar totales por unidad de medida (Pacas, Toneladas Silo, Toneladas Grano)
  const totalesPorUnidad = {};
  historialCortes.forEach((ct) => {
    const unidad = ct.unidad_medida || "Unidades";
    totalesPorUnidad[unidad] =
      (totalesPorUnidad[unidad] || 0) + Number(ct.cantidad_total || 0);
  });

  const resumenUnidades = Object.entries(totalesPorUnidad)
    .map(([u, sum]) => `${sum.toLocaleString("es-MX")} ${u}`)
    .join(" · ");

  if (resumenCont) {
    resumenCont.innerHTML = `
            <div class="card" style="padding: 12px 16px; background: var(--primary-soft); border-color: var(--primary-mid);">
                <strong style="color: var(--primary);">
                    🌾 ${historialCortes.length} corte(s) registrado(s)${resumenUnidades ? ` · ${resumenUnidades}` : ""}
                </strong>
            </div>
        `;
  }

  if (historialCortes.length === 0) {
    cont.innerHTML =
      '<div class="card"><p>No hay cortes o cosechas registradas en el rango seleccionado.</p></div>';
    return;
  }

  cont.innerHTML = historialCortes
    .map((ct) => {
      const tablaObj =
        ct.cultivos_ciclos && ct.cultivos_ciclos.tablas_agricolas
          ? ct.cultivos_ciclos.tablas_agricolas
          : null;
      const rancho =
        tablaObj && tablaObj.ranchos ? tablaObj.ranchos.nombre : "";
      const tabla = tablaObj ? tablaObj.nombre_tabla : "";
      const hectareas = tablaObj ? Number(tablaObj.hectareas || 0) : 0;
      const cultivo = ct.cultivos_ciclos ? ct.cultivos_ciclos.cultivo : "";

      const rendimiento =
        hectareas > 0
          ? `${(Number(ct.cantidad_total) / hectareas).toFixed(1)} ${ct.unidad_medida}/ha`
          : "Sin ha definidas";

      const usuarioObj = (state.usuarios || []).find(
        (u) => String(u.id_usuario) === String(ct.registrado_por),
      );
      const usuarioNombre = usuarioObj
        ? usuarioObj.nombre
        : ct.registrado_por || "Campo";

      const fechaFmt = new Date(
        ct.fecha_corte + "T00:00:00",
      ).toLocaleDateString("es-MX", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });

      return `
            <div class="card" style="border-left: 5px solid var(--gold);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                    <span class="badge" style="background: #fef9c3; color: #854d0e; border: 1px solid #fde047;">
                        CORTE #${ct.numero_corte} · ${cultivo.toUpperCase()}
                    </span>
                    <small style="color: #64748b; font-weight: 700;">📅 ${fechaFmt}</small>
                </div>

                <strong style="font-size: 1.02rem; display: block; margin-bottom: 4px; color: var(--primary);">
                    📍 ${rancho} — ${tabla} (${hectareas} ha)
                </strong>
                <p style="font-size: 0.88rem; color: #1e293b;">
                    🌾 <strong>Producción:</strong> ${Number(ct.cantidad_total).toLocaleString("es-MX")} ${ct.unidad_medida}
                     |  📈 <strong>Rendimiento:</strong> ${rendimiento}<br/>
                    ${ct.humedad_pct !== null && ct.humedad_pct !== undefined ? `💧 <strong>Humedad:</strong> ${ct.humedad_pct}%  |  ` : ""}
                    👷 <strong>Registró:</strong> ${usuarioNombre}
                    ${ct.observaciones ? `<br/>📝 <em>"${ct.observaciones}"</em>` : ""}
                </p>
            </div>
        `;
    })
    .join("");
}

function exportarHistorialCSV() {
  const tipoSelect = document.getElementById("hist-tipo-reporte");
  const tipo = tipoSelect ? tipoSelect.value : "LABORES";

  if (tipo === "CORTES") {
    if (historialCortes.length === 0) {
      return alert("No hay cortes en pantalla para exportar.");
    }

    const encabezados = [
      "ID Corte",
      "Fecha Corte",
      "Numero Corte",
      "Rancho",
      "Tabla",
      "Hectareas Tabla",
      "Cultivo",
      "Cantidad Total",
      "Unidad Medida",
      "Rendimiento por Ha",
      "Humedad %",
      "Registrado Por",
      "Observaciones",
    ];

    const filas = historialCortes.map((ct) => {
      const tablaObj =
        ct.cultivos_ciclos && ct.cultivos_ciclos.tablas_agricolas
          ? ct.cultivos_ciclos.tablas_agricolas
          : null;
      const rancho =
        tablaObj && tablaObj.ranchos ? tablaObj.ranchos.nombre : "";
      const tabla = tablaObj ? tablaObj.nombre_tabla : "";
      const hectareas = tablaObj ? Number(tablaObj.hectareas || 0) : 0;
      const cultivo = ct.cultivos_ciclos ? ct.cultivos_ciclos.cultivo : "";
      const rend =
        hectareas > 0
          ? (Number(ct.cantidad_total) / hectareas).toFixed(2)
          : "0";
      const usuarioObj = (state.usuarios || []).find(
        (u) => String(u.id_usuario) === String(ct.registrado_por),
      );
      const usuario = usuarioObj ? usuarioObj.nombre : ct.registrado_por || "";

      return [
        ct.id_corte,
        ct.fecha_corte,
        ct.numero_corte,
        rancho,
        tabla,
        hectareas,
        cultivo,
        ct.cantidad_total,
        ct.unidad_medida,
        rend,
        ct.humedad_pct ?? "",
        usuario,
        (ct.observaciones || "").replace(/[\r\n]+/g, " "),
      ]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(",");
    });

    descargarCSV(
      encabezados,
      filas,
      `AgroPlan_Cortes_Cosechas_${new Date().toISOString().split("T")[0]}.csv`,
    );
    return;
  }

  // Exportar Labores Terminadas
  if (historialLabores.length === 0) {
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

  const filas = historialLabores.map((ot) => {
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

  descargarCSV(
    encabezados,
    filas,
    `AgroPlan_Labores_${new Date().toISOString().split("T")[0]}.csv`,
  );
}

function descargarCSV(encabezados, filas, nombreArchivo) {
  const csvContenido = "\uFEFF" + [encabezados.join(","), ...filas].join("\n");
  const blob = new Blob([csvContenido], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = nombreArchivo;
  a.click();
  URL.revokeObjectURL(url);
}
