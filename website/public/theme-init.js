(function () {
  try {
    if ('scrollRestoration' in history) {
      history.scrollRestoration = 'manual';
    }
  } catch (e) {}

  try {
    var saved = localStorage.getItem('screenly_website_palette');
    var palette = saved === 'neon_luxe' ? 'neon_luxe' : 'violet_lime';
    var isDecember = new Date().getMonth() === 11;

    var root = document.documentElement;
    root.setAttribute('data-theme', 'oled');
    root.setAttribute('data-palette', palette);
    root.setAttribute('data-holiday-hat', isDecember ? 'on' : 'off');
    root.setAttribute('data-holiday-snow', isDecember ? 'on' : 'off');
    root.style.colorScheme = 'dark';
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'oled');
    document.documentElement.setAttribute('data-palette', 'violet_lime');
  }
})();
