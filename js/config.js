export const SUPABASE_URL = "https://swgqjmowhdkzaodkyvpj.supabase.co";
export const SUPABASE_KEY = "sb_publishable_1PeWHaPebHs1e_vqsqr6Fw_KvQjSl-e";

export const OFFLINE_QUEUE_KEY = "agroplan_offline_queue_v1";
export const SESSION_KEY = "agroplan_user_session_v1";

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
  cortes: [],
  selectedRancho: "TODOS",
  activeOt: null,
};
