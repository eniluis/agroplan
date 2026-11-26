import { state } from "../config.js";
import { supabase } from "../supabaseClient.js";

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

      return `
            <div class="card" style="display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <strong>${ranchoNombre} — ${t.nombre_tabla}</strong>
                    <p style="margin: 4px 0; color: #1b5e20; font-weight: 600;">🌱 ${cultivo}</p>
                    <small style="color: #666;">📐 ${t.hectareas} ha | 💧 ${t.sistema_riego}</small>
                </div>
                <button class="btn-secondary btn-edit-tabla" data-id="${t.id_tabla}" style="padding: 8px 12px;">
                    ✏️ Editar
                </button>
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
}
