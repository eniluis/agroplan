import { state } from "../config.js";
import { supabase } from "../supabaseClient.js";

export function obtenerEstadoCorteAlfalfa(ciclo, cortesCiclo) {
  const mesActual = new Date().getMonth() + 1; // 1-12
  const esTemporadaCalida = mesActual >= 3 && mesActual <= 9;

  const diasAmarillo = esTemporadaCalida ? 25 : 32;
  const diasRojo = esTemporadaCalida ? 33 : 43;

  const fechaBase =
    cortesCiclo.length > 0
      ? cortesCiclo[0].fecha_corte
      : ciclo.fecha_siembra || null;

  if (!fechaBase) return null;

  const dias = Math.floor(
    (new Date() - new Date(fechaBase + "T00:00:00")) / (1000 * 60 * 60 * 24),
  );

  if (dias >= diasRojo) {
    return {
      dias,
      nivel: "ROJO",
      texto: `🔴 LISTA / PASADA DE CORTE (${dias} días)`,
      bg: "#fee2e2",
      color: "#991b1b",
      border: "#fca5a5",
    };
  }
  if (dias >= diasAmarillo) {
    return {
      dias,
      nivel: "AMARILLO",
      texto: `🟡 PRÓXIMA A CORTE (${dias} días · Revisar 10% floración)`,
      bg: "#fef9c3",
      color: "#854d0e",
      border: "#fde047",
    };
  }
  return {
    dias,
    nivel: "VERDE",
    texto: `🟢 En rebrote (${dias} días desde último corte)`,
    bg: "#ccfbf1",
    color: "#0f3d3c",
    border: "#99f6e4",
  };
}

export function inicializarCatalogos(recargarTodo) {
  // Abrir modales rápidos
  document
    .getElementById("btn-abrir-modal-tabla")
    .addEventListener("click", () => {
      if (state.selectedRancho !== "TODOS") {
        document.getElementById("cat-tabla-rancho").value =
          state.selectedRancho;
      }
      document.getElementById("modal-nueva-tabla").style.display = "flex";
    });

  document
    .getElementById("btn-abrir-modal-imp")
    .addEventListener("click", () => {
      if (state.selectedRancho !== "TODOS") {
        document.getElementById("cat-imp-rancho").value = state.selectedRancho;
      }
      document.getElementById("modal-nuevo-imp").style.display = "flex";
    });

  document.querySelectorAll(".cerrar-modales").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("modal-nueva-tabla").style.display = "none";
      document.getElementById("modal-editar-tabla").style.display = "none";
      document.getElementById("modal-nuevo-imp").style.display = "none";
      const modalCorte = document.getElementById("modal-corte-tabla");
      if (modalCorte) modalCorte.style.display = "none";
    });
  });

  // Guardar Nueva Tabla
  document
    .getElementById("btn-guardar-tabla")
    .addEventListener("click", async () => {
      const id_rancho = document.getElementById("cat-tabla-rancho").value;
      const nombre_tabla = document
        .getElementById("cat-tabla-nombre")
        .value.trim();
      const hectareas = parseFloat(
        document.getElementById("cat-tabla-ha").value || 0,
      );
      const sistema_riego = document.getElementById("cat-tabla-riego").value;

      if (!nombre_tabla) return alert("Escribe el nombre de la tabla");
      const id_tabla = `${id_rancho}-${nombre_tabla.toUpperCase().replace(/\s+/g, "")}`;

      const { error } = await supabase.from("tablas_agricolas").upsert({
        id_tabla,
        id_rancho,
        nombre_tabla,
        hectareas,
        sistema_riego,
      });
      if (error) return alert("Error: " + error.message);

      document.getElementById("modal-nueva-tabla").style.display = "none";
      document.getElementById("cat-tabla-nombre").value = "";
      document.getElementById("cat-tabla-ha").value = "";
      await recargarTodo();
    });

  // Guardar Cambios de Tabla (Cultivo + Hectáreas + Riego en un solo paso)
  document
    .getElementById("btn-actualizar-tabla")
    .addEventListener("click", async () => {
      const id_tabla = document.getElementById("edit-tabla-id").value;
      const cultivo = document.getElementById("edit-tabla-cultivo").value;
      const hectareas = parseFloat(
        document.getElementById("edit-tabla-ha").value || 0,
      );
      const sistema_riego = document.getElementById("edit-tabla-riego").value;

      await supabase
        .from("tablas_agricolas")
        .update({ hectareas, sistema_riego })
        .eq("id_tabla", id_tabla);

      const cicloActual = state.ciclos.find((c) => c.id_tabla === id_tabla);
      if (!cicloActual || cicloActual.cultivo !== cultivo) {
        await supabase
          .from("cultivos_ciclos")
          .update({ estatus: "finalizado" })
          .eq("id_tabla", id_tabla)
          .eq("estatus", "activo");
        await supabase.from("cultivos_ciclos").insert({
          id_tabla,
          cultivo,
          fecha_siembra: new Date().toISOString().split("T")[0],
          estatus: "activo",
          creado_por: state.currentUser.id_usuario,
        });
      }

      document.getElementById("modal-editar-tabla").style.display = "none";
      await recargarTodo();
    });

  // Guardar Nuevo Implemento con folio automático IMP-001
  document
    .getElementById("btn-guardar-imp")
    .addEventListener("click", async () => {
      const nombre = document.getElementById("cat-imp-nombre").value.trim();
      const tipo = document.getElementById("cat-imp-tipo").value;
      const numero_serie = document
        .getElementById("cat-imp-serie")
        .value.trim();
      const id_rancho_base = document.getElementById("cat-imp-rancho").value;

      if (!nombre) return alert("Escribe el nombre del implemento");

      const { count } = await supabase
        .from("implementos")
        .select("*", { count: "exact", head: true });
      const siguienteNum = String((count || 0) + 1).padStart(3, "0");
      const id_implemento = `IMP-${siguienteNum}`;

      const { error } = await supabase.from("implementos").insert({
        id_implemento,
        nombre,
        tipo,
        numero_serie: numero_serie || null,
        id_rancho_base,
      });

      if (error) return alert("Error: " + error.message);
      alert(`✅ Implemento registrado: ${id_implemento}`);
      document.getElementById("modal-nuevo-imp").style.display = "none";
      document.getElementById("cat-imp-nombre").value = "";
      document.getElementById("cat-imp-serie").value = "";
      await recargarTodo();
    });

  // Guardar Registro de Corte / Cosecha
  const btnGuardarCorte = document.getElementById("btn-guardar-corte");
  if (btnGuardarCorte) {
    btnGuardarCorte.addEventListener("click", async () => {
      const id_ciclo = parseInt(
        document.getElementById("corte-ciclo-id").value,
        10,
      );
      const numero_corte = parseInt(
        document.getElementById("corte-numero").value || 1,
        10,
      );
      const fecha_corte = document.getElementById("corte-fecha").value;
      const unidad_medida = document.getElementById("corte-unidad").value;
      const cantidad_total = parseFloat(
        document.getElementById("corte-cantidad").value,
      );
      const humedadVal = parseFloat(
        document.getElementById("corte-humedad").value,
      );
      const observaciones = document.getElementById("corte-obs").value.trim();
      const haTabla = parseFloat(
        document.getElementById("corte-tabla-ha").value || 0,
      );

      if (!id_ciclo) return alert("Esta tabla no tiene un cultivo activo.");
      if (isNaN(cantidad_total) || cantidad_total <= 0) {
        return alert("Ingresa la cantidad total obtenida (pacas o toneladas).");
      }

      const { error } = await supabase.from("cosechas_cortes").insert({
        id_ciclo,
        numero_corte,
        fecha_corte,
        unidad_medida,
        cantidad_total,
        humedad_pct: isNaN(humedadVal) ? null : humedadVal,
        observaciones: observaciones || null,
        registrado_por: state.currentUser ? state.currentUser.id_usuario : null,
      });

      if (error) return alert("Error al guardar corte: " + error.message);

      const rendimiento =
        haTabla > 0
          ? ` (${(cantidad_total / haTabla).toFixed(1)} ${unidad_medida}/ha)`
          : "";
      alert(
        `✅ Corte #${numero_corte} registrado: ${cantidad_total} ${unidad_medida}${rendimiento}`,
      );

      document.getElementById("modal-corte-tabla").style.display = "none";
      await recargarTodo();
    });
  }
}

export function llenarSelectoresCatalogos() {
  const optsRanchos = state.ranchos
    .map((r) => `<option value="${r.id_rancho}">${r.nombre}</option>`)
    .join("");
  document.getElementById("cat-tabla-rancho").innerHTML = optsRanchos;
  document.getElementById("cat-imp-rancho").innerHTML = optsRanchos;

  renderizarTablasVisual();
}

export function renderizarTablasVisual() {
  const cont = document.getElementById("lista-tablas-visual");
  if (!cont) return;

  const tablasFiltradas = (state.tablas || []).filter(
    (t) =>
      state.selectedRancho === "TODOS" || t.id_rancho === state.selectedRancho,
  );

  if (tablasFiltradas.length === 0) {
    cont.innerHTML =
      '<div class="card"><p>No hay tablas registradas en este rancho.</p></div>';
    return;
  }

  cont.innerHTML = tablasFiltradas
    .map((t) => {
      const ranchoNombre =
        t.ranchos && t.ranchos.nombre ? t.ranchos.nombre : t.id_rancho;
      const ciclo = (state.ciclos || []).find((c) => c.id_tabla === t.id_tabla);
      const cultivo = ciclo ? ciclo.cultivo : "Sin cultivo activo";
      const esBarbecho = !ciclo || cultivo.toLowerCase().includes("barbecho");
      const esAlfalfa = ciclo && cultivo.toLowerCase().includes("alfalfa");

      const cortesCiclo = ciclo
        ? (state.cortes || [])
            .filter((ct) => String(ct.id_ciclo) === String(ciclo.id_ciclo))
            .sort((a, b) => new Date(b.fecha_corte) - new Date(a.fecha_corte))
        : [];

      let infoCorteHtml = "";
      if (cortesCiclo.length > 0) {
        const ultimo = cortesCiclo[0];
        const rendHa =
          Number(t.hectareas) > 0
            ? (Number(ultimo.cantidad_total) / Number(t.hectareas)).toFixed(1)
            : 0;
        infoCorteHtml += `
          <div style="margin-top: 5px; font-size: 0.78rem; color: #334155;">
            📦 Último: <strong>Corte #${ultimo.numero_corte}</strong> (${ultimo.cantidad_total} ${ultimo.unidad_medida} · ${rendHa}/ha)
          </div>
        `;
      }

      if (esAlfalfa) {
        const semaforo = obtenerEstadoCorteAlfalfa(ciclo, cortesCiclo);
        if (semaforo) {
          infoCorteHtml += `
            <div style="margin-top: 6px; font-size: 0.78rem; color: ${semaforo.color}; background: ${semaforo.bg}; border: 1px solid ${semaforo.border}; padding: 4px 8px; border-radius: 6px; display: inline-block; font-weight: 800;">
              ${semaforo.texto}
            </div>
          `;
        }
      }

      return `
            <div class="card tabla-card" style="display: flex; justify-content: space-between; align-items: center; gap: 10px;">
                <div>
                    <strong>${ranchoNombre} — ${t.nombre_tabla}</strong>
                    <p style="margin: 4px 0; color: #0f3d3c; font-weight: 700;">🌱 ${cultivo}</p>
                    <small style="color: #64748b; display: block;">📐 ${t.hectareas} ha | 💧 ${t.sistema_riego}</small>
                    ${infoCorteHtml}
                </div>
                <div style="display: flex; flex-direction: column; gap: 6px; min-width: 98px;">
                    <button class="btn-secondary btn-edit-tabla" data-id="${t.id_tabla}" style="padding: 7px 10px; width: 100%;">
                        ✏️ Editar
                    </button>
                    ${
                      !esBarbecho
                        ? `
                    <button class="btn-primary btn-corte-tabla" data-id="${t.id_tabla}" style="padding: 7px 10px; margin-top: 0; min-height: 36px; font-size: 0.82rem;">
                        🌾 Corte
                    </button>`
                        : ""
                    }
                </div>
            </div>
        `;
    })
    .join("");

  cont.querySelectorAll(".btn-edit-tabla").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id_tabla = btn.dataset.id;
      const tabla = state.tablas.find((t) => t.id_tabla === id_tabla);
      const ciclo = state.ciclos.find((c) => c.id_tabla === id_tabla);
      const ranchoNombre =
        tabla.ranchos && tabla.ranchos.nombre
          ? tabla.ranchos.nombre
          : tabla.id_rancho;

      document.getElementById("edit-tabla-id").value = id_tabla;
      document.getElementById("edit-tabla-titulo").textContent =
        `${ranchoNombre} — ${tabla.nombre_tabla}`;
      document.getElementById("edit-tabla-ha").value = tabla.hectareas || 0;
      document.getElementById("edit-tabla-riego").value =
        tabla.sistema_riego || "Por definir";
      if (ciclo)
        document.getElementById("edit-tabla-cultivo").value = ciclo.cultivo;

      document.getElementById("modal-editar-tabla").style.display = "flex";
    });
  });

  cont.querySelectorAll(".btn-corte-tabla").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id_tabla = btn.dataset.id;
      const tabla = state.tablas.find((t) => t.id_tabla === id_tabla);
      const ciclo = state.ciclos.find((c) => c.id_tabla === id_tabla);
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
      document.getElementById("corte-unidad").value = ciclo.cultivo
        .toLowerCase()
        .includes("maíz")
        ? "Toneladas Silo"
        : "Pacas";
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
