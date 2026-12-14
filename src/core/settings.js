const STORAGE_KEY = 'horagai_bay_settings_v1';

const DEFAULT_SETTINGS = {
  theme: 'dark',
  animations: true,
  lastTab: 'battle',
  trashLimitBytes: 500 * 1024 * 1024 // 500MB default
};

let currentSettings = loadSettings();

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
  } catch {
    // ignore localStorage quota errors
  }
}

export function getSettings() {
  return { ...currentSettings };
}

export function updateSettings(patch) {
  currentSettings = { ...currentSettings, ...patch };
  saveSettings();
  applyVisualSettings();
  return getSettings();
}

export function applyVisualSettings() {
  const root = document.documentElement;
  root.setAttribute('data-theme', currentSettings.theme === 'light' ? 'light' : 'dark');
  root.setAttribute('data-animations', currentSettings.animations ? 'on' : 'off');
}
