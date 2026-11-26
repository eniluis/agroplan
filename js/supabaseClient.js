import { SUPABASE_URL, SUPABASE_KEY, OFFLINE_QUEUE_KEY, state } from './config.js';

export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

export function actualizarEstadoRed() {
    const el = document.getElementById('net-status');
    if (el) {
        el.textContent = state.isOnline ? 'En línea' : 'Sin señal (Offline)';
        el.className = `badge ${state.isOnline ? 'online' : 'offline'}`;
    }
    const btnSync = document.getElementById('btn-sync');
    if (btnSync) {
        btnSync.style.display = state.offlineQueue.length > 0 ? 'inline-block' : 'none';
        btnSync.textContent = `Sincronizar (${state.offlineQueue.length})`;
    }
}

export function encolarOffline(item) {
    state.offlineQueue.push(item);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(state.offlineQueue));
    actualizarEstadoRed();
    alert('Sin señal: guardado en el teléfono. Se subirá al recuperar internet.');
}

export async function sincronizarColaOffline(onComplete) {
    if (!state.isOnline || state.offlineQueue.length === 0) return;
    const pendientes = [...state.offlineQueue];
    state.offlineQueue = [];
    for (const op of pendientes) {
        if (op.accion === 'update') await supabase.from(op.tabla).update(op.payload).eq(op.pk || 'id_ot', op.id);
        if (op.accion === 'insert') await supabase.from(op.tabla).insert(op.payload);
    }
    localStorage.setItem(OFFLINE_QUEUE_KEY, '[]');
    actualizarEstadoRed();
    if (onComplete) await onComplete();
}