(function () {
  var ACCENTS = {
    blue: '#3B82F6',
    indigo: '#6366F1',
    purple: '#A855F7',
    violet_lime: '#7D39EB',
    neon_luxe: '#FF0055',
    emerald: '#10B981',
    amber: '#F59E0B',
    rose: '#F43F5E',
  };
  var HEAT = {
    blue: {
      oled: ['#172554', '#1d4ed8', '#3b82f6', '#60a5fa'],
      light: ['#dbeafe', '#93c5fd', '#3b82f6', '#1d4ed8'],
    },
    indigo: {
      oled: ['#1e1b4b', '#4338ca', '#6366f1', '#818cf8'],
      light: ['#e0e7ff', '#a5b4fc', '#6366f1', '#4338ca'],
    },
    purple: {
      oled: ['#3b0764', '#7e22ce', '#a855f7', '#c084fc'],
      light: ['#f3e8ff', '#d8b4fe', '#a855f7', '#7e22ce'],
    },
    violet_lime: {
      oled: ['#2e1065', '#5b21b6', '#7d39eb', '#c6ff33'],
      light: ['#ede9fe', '#c4b5fd', '#7d39eb', '#4c1d95'],
    },
    neon_luxe: {
      oled: ['#4c0519', '#9f1239', '#ff0055', '#bbef1f'],
      light: ['#ffe4e6', '#fda4af', '#e11d48', '#881337'],
    },
    emerald: {
      oled: ['#064e3b', '#047857', '#10b981', '#34d399'],
      light: ['#d1fae5', '#6ee7b7', '#10b981', '#047857'],
    },
    amber: {
      oled: ['#451a03', '#b45309', '#f59e0b', '#fbbf24'],
      light: ['#fef3c7', '#fcd34d', '#f59e0b', '#b45309'],
    },
    rose: {
      oled: ['#4c0519', '#be123c', '#f43f5e', '#fb7185'],
      light: ['#ffe4e6', '#fda4af', '#f43f5e', '#be123c'],
    },
  };
  try {
    var raw = localStorage.getItem('screenly_appearance_cache');
    var parsed = raw ? JSON.parse(raw) : null;
    var theme = parsed && parsed.theme === 'light' ? 'light' : 'oled';
    var accentKey = (parsed && ACCENTS[parsed.accent] && parsed.accent) || 'blue';
    var accentHex = ACCENTS[accentKey] || ACCENTS.blue;
    var stops = (HEAT[accentKey] && HEAT[accentKey][theme]) || HEAT.blue[theme];

    var now = new Date();
    var isDecember = now.getMonth() === 11;
    var seasonYear = now.getFullYear();
    var sameSeason = parsed && parsed.holidaySeasonYear === seasonYear;
    var holidayHat = isDecember && (!sameSeason || parsed.holidayHatEnabled !== false);
    var holidaySnow = isDecember && (!sameSeason || parsed.holidaySnowEnabled !== false);

    var root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-holiday-hat', holidayHat ? 'on' : 'off');
    root.setAttribute('data-holiday-snow', holidaySnow ? 'on' : 'off');
    root.style.setProperty('--accent-color', accentHex);
    root.style.setProperty('--accent-soft', accentHex + '24');
    root.style.setProperty('--heat-1', stops[0]);
    root.style.setProperty('--heat-2', stops[1]);
    root.style.setProperty('--heat-3', stops[2]);
    root.style.setProperty('--heat-4', stops[3]);
    root.style.colorScheme = theme === 'light' ? 'light' : 'dark';
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'oled');
  }
})();
