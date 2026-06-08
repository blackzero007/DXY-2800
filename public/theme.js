(function() {
  const STORAGE_KEY = 'theme-preference';
  const THEME_LIGHT = 'light';
  const THEME_DARK = 'dark';

  function getStoredTheme() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return null;
    }
  }

  function setStoredTheme(theme) {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (e) {
      console.warn('无法保存主题偏好:', e);
    }
  }

  function getSystemTheme() {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return THEME_DARK;
    }
    return THEME_LIGHT;
  }

  function getCurrentTheme() {
    const stored = getStoredTheme();
    if (stored === THEME_LIGHT || stored === THEME_DARK) {
      return stored;
    }
    return getSystemTheme();
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    updateToggleButton(theme);
  }

  function updateToggleButton(theme) {
    const btn = document.getElementById('themeToggleBtn');
    if (!btn) return;
    btn.innerHTML = theme === THEME_DARK ? '☀️' : '🌙';
    btn.setAttribute('aria-label', theme === THEME_DARK ? '切换到亮色模式' : '切换到暗色模式');
    btn.title = theme === THEME_DARK ? '切换到亮色模式' : '切换到暗色模式';
  }

  function toggleTheme() {
    const current = getCurrentTheme();
    const next = current === THEME_DARK ? THEME_LIGHT : THEME_DARK;
    setStoredTheme(next);
    applyTheme(next);
  }

  function createToggleButton() {
    const btn = document.createElement('button');
    btn.id = 'themeToggleBtn';
    btn.className = 'theme-toggle-btn';
    btn.type = 'button';
    btn.addEventListener('click', toggleTheme);
    document.body.appendChild(btn);
    updateToggleButton(getCurrentTheme());
  }

  function init() {
    const theme = getCurrentTheme();
    applyTheme(theme);

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', createToggleButton);
    } else {
      createToggleButton();
    }

    if (window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = function(e) {
        if (!getStoredTheme()) {
          applyTheme(e.matches ? THEME_DARK : THEME_LIGHT);
        }
      };
      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', handleChange);
      } else if (mediaQuery.addListener) {
        mediaQuery.addListener(handleChange);
      }
    }
  }

  init();

  window.ThemeManager = {
    getCurrentTheme: getCurrentTheme,
    toggleTheme: toggleTheme,
    applyTheme: function(theme) {
      setStoredTheme(theme);
      applyTheme(theme);
    }
  };

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
      navigator.serviceWorker.register('/sw.js')
        .then(function(registration) {
          console.log('ServiceWorker 注册成功:', registration.scope);
        })
        .catch(function(error) {
          console.log('ServiceWorker 注册失败:', error);
        });
    });
  }
})();
