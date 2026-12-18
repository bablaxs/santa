// Zapis gry w localStorage (autozapis + wznawianie).
import { freshSave } from '../game/economy.js';

const KEY = 'swiateczny-skok-save-v2';
const SKEY = 'swiateczny-skok-settings';

export const defaultSettings = () => ({ quality: ((typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) ? 'niska' : 'srednia'), master: 0.8, music: 0.55, sfx: 0.9, sensitivity: 1, invertY: false, fov: 62, shake: true, showFps: false });

export const Save = {
  has() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } },
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      const base = freshSave();
      return { ...base, ...d, stats: { ...base.stats, ...(d.stats || {}) }, items: { ...base.items, ...(d.items || {}) } };
    } catch (e) { return null; }
  },
  write(data) { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } },
  clear() { try { localStorage.removeItem(KEY); } catch (e) { /* */ } },
  settings() { try { return { ...defaultSettings(), ...JSON.parse(localStorage.getItem(SKEY) || '{}') }; } catch (e) { return defaultSettings(); } },
  writeSettings(s) { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch (e) { /* */ } },
};
