// Helper compartilhado para Contato de Confiança e botão de ajuda no alerta médico.
// Nunca envia nada automaticamente — apenas abre o link do WhatsApp para o usuário confirmar.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HR60TrustedContact = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const RED_FLAG_SET = new Set(['dor_no_peito', 'falta_de_ar', 'tontura', 'palpitacao']);

  function normalizePhone(raw, defaultCountryCode) {
    let digits = String(raw || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length < 8) return '';
    const cc = String(defaultCountryCode || '55').replace(/\D/g, '') || '55';
    if (digits.length === 10 || digits.length === 11) {
      return cc + digits;
    }
    return digits;
  }

  function loadContact(storage, key) {
    try {
      if (!storage || typeof storage.getItem !== 'function') return null;
      const raw = storage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const name = String(parsed.name || '').trim();
      const phone = normalizePhone(parsed.phone || '');
      if (!name || !phone) return null;
      return { name, phone, rawPhone: String(parsed.rawPhone || parsed.phone || phone).trim() };
    } catch (_) {
      return null;
    }
  }

  function saveContact(storage, key, contact) {
    const name = String((contact && contact.name) || '').trim();
    const rawPhone = String((contact && contact.phone) || '').trim();
    const phone = normalizePhone(rawPhone);
    if (!name || !phone) {
      return { ok: false, contact: null };
    }
    const payload = { name, phone, rawPhone };
    try {
      if (storage && typeof storage.setItem === 'function') {
        storage.setItem(key, JSON.stringify(payload));
      }
    } catch (_) {}
    return { ok: true, contact: payload };
  }

  function clearContact(storage, key) {
    try {
      if (storage && typeof storage.removeItem === 'function') {
        storage.removeItem(key);
      }
    } catch (_) {}
  }

  function buildHelpMessage(opts) {
    const o = opts || {};
    const t = typeof o.t === 'function' ? o.t : (k) => k;
    const contactName = String(o.contactName || '').trim();
    const syms = Array.isArray(o.symptoms)
      ? o.symptoms.filter((s) => RED_FLAG_SET.has(s))
      : [];
    const symLabels = syms.map((s) => {
      const tr = t('symptom.' + s);
      return tr && tr !== 'symptom.' + s ? tr : s;
    });
    const symText = symLabels.length ? symLabels.join(', ') : t('symptom.dor_no_peito');
    const userSuffix = o.userName && String(o.userName).trim()
      ? ' — ' + String(o.userName).trim()
      : '';
    return t('trusted.waMessage')
      .replace('{contact}', contactName)
      .replace('{symptoms}', symText)
      .replace('{user}', userSuffix);
  }

  function buildWhatsAppUrl(phoneDigits, message, isDesktop) {
    const digits = normalizePhone(phoneDigits);
    if (!digits) return '';
    const encoded = encodeURIComponent(String(message || ''));
    return isDesktop
      ? 'https://web.whatsapp.com/send?phone=' + digits + '&text=' + encoded
      : 'https://wa.me/' + digits + '?text=' + encoded;
  }

  return {
    RED_FLAG_SET,
    normalizePhone,
    loadContact,
    saveContact,
    clearContact,
    buildHelpMessage,
    buildWhatsAppUrl,
  };
});
