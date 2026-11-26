import { state } from "../config.js";
import { supabase } from "../supabaseClient.js";

export function inicializarProgramacion(recargarTodo) {
  document.getElementById("ot-ciclo").addEventListener("change", () => {
    filtrarManejosPorCultivo();
  });

  document
    .getElementById("btn-crear-ot")
    .addEventListener("click", async () => {
      const selCiclo = document.getElementById("ot-ciclo");
      if (!selCiclo.value)
        return alert("Primero selecciona una tabla con cultivo activo");
      if (!document.getElementById("ot-manejo").value)
        return alert("Selecciona una labor válida para este cultivo");

      const nuevaOt = {
        id_ciclo: parseInt(selCiclo.value),
        id_manejo: parseInt(document.getElementById("ot-manejo").value),
        fecha_programada: document.getElementById("ot-fecha").value,
        hectareas_programadas: parseFloat(
          selCiclo.selectedOptions[0].dataset.ha || 0,
        ),
        id_tractor: document.getElementById("ot-tractor").value || null,
        id_implemento: document.getElementById("ot-implemento").value || null,
        id_operador: document.getElementById("ot-operador").value || null,
        estatus: "programada",
        creado_por: state.currentUser.id_usuario,
      };

      const { error } = await supabase.from("ordenes_trabajo").insert(nuevaOt);
      if (error) return alert("Error al programar: " + error.message);
      alert("✅ Orden de trabajo programada");
      await recargarTodo();
    });
}

export function filtrarManejosPorCultivo() {
  const selCiclo = document.getElementById("ot-ciclo");
  const selManejo = document.getElementById("ot-manejo");
  const idCiclo = parseInt(selCiclo.value);
  const cicloActual = (state.ciclos || []).find((c) => c.id_ciclo === idCiclo);

  if (!cicloActual) {
    selManejo.innerHTML =
      '<option value="">-- Selecciona primero una tabla --</option>';
    return;
  }

  const cultivoTabla = (cicloActual.cultivo || "").trim();

  const manejosCompatibles = (state.manejos || []).filter((m) => {
    const aplicables = m.cultivos_aplicables || ["TODOS"];
    if (aplicables.includes("TODOS")) return true;
    // Coincidencia exacta o parcial (ej. 'Barbecho' con 'Barbecho / Sin Sembrar')
    return aplicables.some(
      (app) =>
        cultivoTabla.toLowerCase().includes(app.toLowerCase()) ||
        app.toLowerCase().includes(cultivoTabla.toLowerCase()),
    );
  });

  if (manejosCompatibles.length === 0) {
    selManejo.innerHTML = `<option value="">-- Sin manejos configurados para ${cultivoTabla} --</option>`;
  } else {
    selManejo.innerHTML = manejosCompatibles
      .map(
        (m) =>
          `<option value="${m.id_manejo}">[${m.id_manejo}] ${m.nombre_manejo}</option>`,
      )
      .join("");
  }
}

export function llenarSelectoresProgramacion() {
  const selCiclo = document.getElementById("ot-ciclo");

  const ciclosFiltrados = (state.ciclos || []).filter((c) => {
    const tabla =
      c.tablas_agricolas ||
      state.tablas.find((t) => t.id_tabla === c.id_tabla) ||
      {};
    return (
      state.selectedRancho === "TODOS" ||
      tabla.id_rancho === state.selectedRancho
    );
  });

  if (ciclosFiltrados.length === 0) {
    selCiclo.innerHTML =
      '<option value="">-- Sin cultivos activos en este rancho --</option>';
  } else {
    selCiclo.innerHTML = ciclosFiltrados
      .map((c) => {
        const tabla =
          c.tablas_agricolas ||
          state.tablas.find((t) => t.id_tabla === c.id_tabla) ||
          {};
        const ranchoObj =
          tabla.ranchos ||
          state.ranchos.find((r) => r.id_rancho === tabla.id_rancho) ||
          {};
        const nombreRancho = ranchoObj.nombre || tabla.id_rancho || "Rancho";
        const nombreTabla = tabla.nombre_tabla || c.id_tabla;
        const ha = tabla.hectareas || 0;

        return `<option value="${c.id_ciclo}" data-ha="${ha}">
                ${nombreRancho} - ${nombreTabla} (${c.cultivo} · ${ha} ha)
            </option>`;
      })
      .join("");
  }

  // Filtrar automáticamente las labores según la primera tabla seleccionada
  filtrarManejosPorCultivo();

  document.getElementById("ot-tractor").innerHTML = state.tractores
    .map(
      (t) =>
        `<option value="${t.id_tractor}">${t.id_tractor} - ${t.modelo} (En: ${t.ultima_ubicacion_conocida} | ${t.estado_asignacion})</option>`,
    )
    .join("");

  document.getElementById("ot-implemento").innerHTML =
    '<option value="">-- Ninguno / Autopropulsada --</option>' +
    state.implementos
      .map(
        (i) =>
          `<option value="${i.id_implemento}">${i.nombre} (S/N: ${i.numero_serie || "N/A"})</option>`,
      )
      .join("");

  document.getElementById("ot-operador").innerHTML = state.usuarios
    .map((u) => `<option value="${u.id_usuario}">${u.nombre}</option>`)
    .join("");

  document.getElementById("ot-fecha").valueAsDate = new Date();
}
