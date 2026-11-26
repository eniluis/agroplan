export const SUPABASE_URL = 'https://swgqjmowhdkzaodkyvpj.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_1PeWHaPebHs1e_vqsqr6Fw_KvQjSl-e';

export const OFFLINE_QUEUE_KEY = 'agroplan_offline_queue_v1';
export const SESSION_KEY = 'agroplan_user_session_v1';

export const ESPECIALIDADES_MNT = {
    MECANICO: { code: 'MECANICO', label: '🚜 Mecánico', responsable: 'Teófilo', phone: '5214581073339' },
    ELECTRICO: { code: 'ELECTRICO', label: '⚡ Eléctrico', responsable: 'Teófilo', phone: '5214581073339' },
    SOLDADURA: { code: 'SOLDADURA', label: '🏗️ Soldadura', responsable: 'Roberto Maldonado', phone: '5214922889474' },
    HIDRAULICO: { code: 'HIDRAULICO', label: '💧 Hidráulico', responsable: 'Roberto Maldonado', phone: '5214922889474' }
};

export const state = {
    currentUser: null,
    isOnline: navigator.onLine,
    offlineQueue: [],
    ranchos: [],
    tablas: [],
    ciclos: [],
    manejos: [],
    tractores: [],
    implementos: [],
    ordenes: [],
    usuarios: [],
    selectedRancho: 'TODOS',
    activeOt: null
};