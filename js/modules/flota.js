import { state } from '../config.js';

export function renderizarFlota() {
    document.getElementById('lista-flota').innerHTML = state.tractores.map(t => `
        <div class="card">
            <strong>${t.id_tractor} — ${t.modelo}</strong>
            <p>📍 Última ubicación: <strong>${t.ultima_ubicacion_conocida}</strong></p>
            <p>📋 Estado: <strong>${t.estado_asignacion}</strong> | Fallas abiertas: ${t.fallas_abiertas}</p>
        </div>
    `).join('');
}