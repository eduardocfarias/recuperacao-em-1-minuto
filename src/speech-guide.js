// Narração por voz guiada (Web Speech API) nos 60 segundos de recuperação.
// 100% nativa e offline — zero chamadas de rede. Funciona em Browser e Electron.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HR60SpeechGuide = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LOCALE_MAP = {
    pt: 'pt-BR',
    en: 'en-US',
    es: 'es-ES',
    zh: 'zh-CN',
  };

  const MILESTONE_KEYS = {
    60: 'rest.voice.holdStill',
    30: 'rest.voice.30s',
    10: 'rest.voice.10s',
    0: 'rest.voice.done',
  };

  let cachedVoices = [];
  let preloadAttached = false;

  function normalizeLocale(locale) {
    const raw = String(locale || 'pt-BR').trim().toLowerCase();
    const prefix = raw.split(/[-_]/)[0];
    const key = LOCALE_MAP[prefix] ? prefix : 'pt';
    return {
      key,
      bcp47: LOCALE_MAP[key],
      prefix: key,
    };
  }

  function getRateForLocale(locale) {
    const { key } = normalizeLocale(locale);
    return key === 'zh' ? 0.8 : 0.9;
  }

  function getSpeechApi() {
    if (typeof window === 'undefined') return null;
    if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance === 'undefined') {
      return null;
    }
    return window.speechSynthesis;
  }

  function refreshVoices() {
    const synth = getSpeechApi();
    if (!synth || typeof synth.getVoices !== 'function') return [];
    try {
      const list = synth.getVoices();
      if (Array.isArray(list) && list.length > 0) {
        cachedVoices = list;
      }
      return cachedVoices;
    } catch (_) {
      return cachedVoices;
    }
  }

  function preloadVoices() {
    const synth = getSpeechApi();
    if (!synth) return [];
    refreshVoices();
    if (!preloadAttached && typeof synth.addEventListener === 'function') {
      preloadAttached = true;
      synth.addEventListener('voiceschanged', refreshVoices);
    }
    return cachedVoices;
  }

  // Cascata: voz exata -> voz por prefixo -> voz padrão do sistema -> somente visual.
  function selectVoice(voices, locale) {
    const { bcp47, prefix } = normalizeLocale(locale);
    const list = Array.isArray(voices) ? voices : [];
    if (list.length === 0) {
      return { voice: null, languageMatched: false, fallbackDefault: false };
    }
    const targetLower = bcp47.toLowerCase();
    const exact = list.find((v) => v && v.lang && String(v.lang).toLowerCase() === targetLower);
    if (exact) {
      return { voice: exact, languageMatched: true, fallbackDefault: false };
    }
    const byPrefix = list.find((v) => {
      if (!v || !v.lang) return false;
      const l = String(v.lang).toLowerCase();
      return l === prefix || l.startsWith(prefix + '-') || l.startsWith(prefix + '_');
    });
    if (byPrefix) {
      return { voice: byPrefix, languageMatched: true, fallbackDefault: false };
    }
    const def = list.find((v) => v && v.default) || list[0] || null;
    return { voice: def, languageMatched: false, fallbackDefault: Boolean(def) };
  }

  function cancel() {
    const synth = getSpeechApi();
    if (!synth) return;
    try {
      synth.cancel();
    } catch (_) {}
  }

  function speakText(text, locale, options) {
    const opts = options || {};
    const { bcp47 } = normalizeLocale(locale);
    if (!text) return { spoken: false, unavailable: false, text: '' };

    const synth = getSpeechApi();
    if (!synth) {
      if (typeof opts.onUnavailable === 'function') opts.onUnavailable();
      return { spoken: false, unavailable: true, text };
    }

    const voices = refreshVoices();
    const selection = selectVoice(voices, locale);
    const noLanguageVoice = voices.length > 0 && !selection.languageMatched;

    if (noLanguageVoice && typeof opts.onUnavailable === 'function') {
      opts.onUnavailable();
    }

    try {
      // Evita fila acumulada caso uma fala anterior ainda esteja ativa.
      synth.cancel();
      const UtteranceCtor = window.SpeechSynthesisUtterance;
      const utter = new UtteranceCtor(text);
      utter.lang = bcp47;
      if (selection.voice) utter.voice = selection.voice;
      utter.rate = getRateForLocale(locale);
      utter.pitch = 1.0;
      utter.volume = 1.0;
      utter.onerror = () => {
        if (typeof opts.onUnavailable === 'function') opts.onUnavailable();
      };
      synth.speak(utter);
      return {
        spoken: true,
        unavailable: noLanguageVoice,
        languageMatched: selection.languageMatched,
        text,
      };
    } catch (_) {
      if (typeof opts.onUnavailable === 'function') opts.onUnavailable();
      return { spoken: false, unavailable: true, text };
    }
  }

  function getMilestoneKey(secondsLeft) {
    const s = Math.round(Number(secondsLeft));
    return Object.prototype.hasOwnProperty.call(MILESTONE_KEYS, s) ? MILESTONE_KEYS[s] : null;
  }

  function speakAt(secondsLeft, locale, translateFn, options) {
    const key = getMilestoneKey(secondsLeft);
    if (!key) return null;
    const text = typeof translateFn === 'function' ? translateFn(key) : key;
    if (options && typeof options.onCaption === 'function') {
      options.onCaption(text, key, secondsLeft);
    }
    return speakText(text, locale, options);
  }

  // Controlador de sessão para os 60s de descanso:
  // trava o idioma no início do descanso para não confundir o usuário ofegante.
  function createRestVoiceController(cfg) {
    let active = false;
    let lockedLocale = 'pt';
    let lastKey = null;
    let lastText = '';
    const spoken = new Set();

    function fire(secondsLeft) {
      if (!active) return null;
      const key = getMilestoneKey(secondsLeft);
      if (!key || spoken.has(key)) return null;
      spoken.add(key);
      lastKey = key;
      const t = cfg && typeof cfg.t === 'function' ? cfg.t : (k) => k;
      lastText = t(key);
      if (cfg && typeof cfg.onPrompt === 'function') {
        cfg.onPrompt(lastText, key, secondsLeft);
      }
      return speakText(lastText, lockedLocale, {
        onUnavailable: cfg && cfg.onUnavailable,
      });
    }

    return {
      start() {
        preloadVoices();
        cancel();
        active = true;
        spoken.clear();
        lastKey = null;
        lastText = '';
        lockedLocale = cfg && typeof cfg.getLocale === 'function' ? cfg.getLocale() : 'pt';
        return fire(60);
      },
      tick(secondsLeft) {
        if (!active) return null;
        const s = Math.round(Number(secondsLeft));
        if (s === 30 || s === 10 || s === 0) {
          return fire(s);
        }
        return null;
      },
      repeatLast() {
        if (!active || !lastText) return null;
        return speakText(lastText, lockedLocale, {
          onUnavailable: cfg && cfg.onUnavailable,
        });
      },
      stop() {
        active = false;
        spoken.clear();
        cancel();
      },
      isActive() {
        return active;
      },
      getLockedLocale() {
        return lockedLocale;
      },
    };
  }

  return {
    LOCALE_MAP,
    MILESTONE_KEYS,
    normalizeLocale,
    getRateForLocale,
    preloadVoices,
    selectVoice,
    getMilestoneKey,
    speakText,
    speakAt,
    cancel,
    createRestVoiceController,
  };
});
