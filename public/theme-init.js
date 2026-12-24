(function () {
  var ACCENTS = {
    blue: '#3B82F6',
    indigo: '#6366F1',
    purple: '#A855F7',
    emerald: '#17C662',
    amber: '#F59E0B',
    rose: '#F43F5E',
  };
  var HEAT = {
    blue: ['#172554', '#1d4ed8', '#3b82f6', '#60a5fa'],
    indigo: ['#1e1b4b', '#4338ca', '#6366f1', '#818cf8'],
    purple: ['#3b0764', '#7e22ce', '#a855f7', '#c084fc'],
    emerald: ['#052e16', '#0d5e2f', '#17c662', '#f5ff6c'],
    amber: ['#451a03', '#b45309', '#f59e0b', '#fbbf24'],
    rose: ['#4c0519', '#be123c', '#f43f5e', '#fb7185'],
  };
  try {
    var raw = localStorage.getItem('screenly_appearance_cache');
    var parsed = raw ? JSON.parse(raw) : null;
    var accentKey = (parsed && ACCENTS[parsed.accent] && parsed.accent) || 'emerald';
    var accentHex = ACCENTS[accentKey] || ACCENTS.emerald;
    var stops = HEAT[accentKey] || HEAT.emerald;

    var now = new Date();
    var isDecember = now.getMonth() === 11;
    var seasonYear = now.getFullYear();
    var sameSeason = parsed && parsed.holidaySeasonYear === seasonYear;
    var holidayHat = isDecember && (!sameSeason || parsed.holidayHatEnabled !== false);
    var holidaySnow = isDecember && (!sameSeason || parsed.holidaySnowEnabled !== false);

    var root = document.documentElement;
    root.setAttribute('data-theme', 'oled');
    root.setAttribute('data-holiday-hat', holidayHat ? 'on' : 'off');
    root.setAttribute('data-holiday-snow', holidaySnow ? 'on' : 'off');
    root.style.setProperty('--accent-color', accentHex);
    root.style.setProperty('--accent-soft', accentHex + '24');
    root.style.setProperty('--heat-1', stops[0]);
    root.style.setProperty('--heat-2', stops[1]);
    root.style.setProperty('--heat-3', stops[2]);
    root.style.setProperty('--heat-4', stops[3]);
    root.style.colorScheme = 'dark';
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'oled');
    document.documentElement.style.colorScheme = 'dark';
  }
})();
