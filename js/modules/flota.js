import { state } from "../config.js";

function normalizarTexto(txt) {
  return String(txt || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function renderizarFlota() {
  const cont = document.getElementById("lista-flota");
  if (!cont) return;

  const ranchoObj = (state.ranchos || []).find(
    (r) => String(r.id_rancho) === String(state.selectedRancho),
  );
  const nombreRanchoBuscado = ranchoObj
    ? normalizarTexto(ranchoObj.nombre)
    : "";
  const idRanchoBuscado = normalizarTexto(state.selectedRancho);

  const flotaFiltrada = (state.tractores || []).filter((t) => {
    if (state.selectedRancho === "TODOS") return true;

    const idBase = normalizarTexto(t.id_rancho_base);
    const ubicacionActual = normalizarTexto(t.ultima_ubicacion_conocida);

    return (
      idBase === idRanchoBuscado ||
      ubicacionActual === idRanchoBuscado ||
      (nombreRanchoBuscado !== "" &&
        ubicacionActual.includes(nombreRanchoBuscado))
    );
  });

  if (flotaFiltrada.length === 0) {
    cont.innerHTML =
      '<div class="card"><p>No hay tractores ni autopropulsadas ubicadas en este rancho.</p></div>';
    return;
  }

  cont.innerHTML = flotaFiltrada
    .map((t) => {
      const ubicacion =
        t.ultima_ubicacion_conocida ||
        t.id_rancho_base ||
        "Sin ubicación registrada";
      const asignacion = t.estado_asignacion || "Disponible";
      const tieneFallas = Number(t.fallas_abiertas || 0) > 0;
      const esTaller =
        tieneFallas || normalizarTexto(t.estatus_operativo).includes("taller");

      const colorBorde = esTaller ? "#dc2626" : "#166534";
      const badgeBg = esTaller ? "#fee2e2" : "#dcfce7";
      const badgeColor = esTaller ? "#dc2626" : "#166534";
      const textoBadge = tieneFallas
        ? `⚠️ ${t.fallas_abiertas} Falla(s)`
        : asignacion;

      let textoDiesel = "";
      if (t.ultima_carga_diesel) {
        const fecha = new Date(t.ultima_carga_diesel).toLocaleDateString(
          "es-MX",
          {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          },
        );
        textoDiesel = ` | ⛽ Últ. carga: ${fecha}`;
      }

      return `
            <div class="card" style="border-left: 5px solid ${colorBorde};">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                    <div>
                        <strong style="font-size: 1rem;">🚜 ${t.id_tractor} — ${t.modelo || "Equipo"}</strong>
                        <p style="margin: 4px 0; color: #0f3d24; font-weight: 700;">📍 ${ubicacion}</p>
                        <small style="color: #64748b;">Serie: ${t.serie || "S/N"}${textoDiesel}</small>
                    </div>
                    <span class="badge" style="background: ${badgeBg}; color: ${badgeColor};">
                        ${textoBadge}
                    </span>
                </div>
            </div>
        `;
    })
    .join("");
}
