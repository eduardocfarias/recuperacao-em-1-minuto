// Gerador de "Folha Pronta para o Cardiologista" (Resumo Imprimível / PDF via window.print).
// 100% cliente, offline e gratuito — sem bibliotecas pagas nem chamadas de servidor.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HR60PrintSummary = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LOCALE_MAP = {
    pt: 'pt-BR',
    en: 'en-US',
    es: 'es-ES',
    zh: 'zh-CN',
  };

  function toBcp47(locale) {
    const raw = String(locale || 'pt-BR').trim().toLowerCase().split(/[-_]/)[0];
    return LOCALE_MAP[raw] || 'pt-BR';
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function filterEntries(entries, period, nowMs) {
    const list = Array.isArray(entries) ? entries.filter((x) => x && typeof x === 'object') : [];
    const sorted = list.slice().sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
    if (period === 'all') return sorted;
    if (period === 'last30days') {
      const ref = Number.isFinite(nowMs) ? nowMs : Date.now();
      const cutoff = ref - 30 * 24 * 60 * 60 * 1000;
      return sorted.filter((x) => Number(x.at) >= cutoff);
    }
    return sorted.slice(0, 10);
  }

  function formatDateTime(atMs, bcp47) {
    const num = Number(atMs);
    if (!Number.isFinite(num) || num <= 0) return '—';
    const d = new Date(num);
    if (!Number.isFinite(d.getTime())) return '—';
    try {
      return new Intl.DateTimeFormat(bcp47, {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(d);
    } catch (_) {
      return d.toLocaleString();
    }
  }

  function formatNumber(val, bcp47, decimals) {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    try {
      return new Intl.NumberFormat(bcp47, {
        minimumFractionDigits: decimals || 0,
        maximumFractionDigits: decimals || 0,
      }).format(n);
    } catch (_) {
      return String(decimals ? n.toFixed(decimals) : Math.round(n));
    }
  }

  function formatPosition(pos, t) {
    if (!pos) return '—';
    const p = String(pos).toLowerCase();
    if (p === 'standing' || p === 'em_pe' || p === 'em pe') return t('summary.pos.standing');
    if (p === 'sitting' || p === 'sentado') return t('summary.pos.sitting');
    return '—';
  }

  function formatSymptoms(entry, t) {
    const parts = [];
    if (Array.isArray(entry.symptoms) && entry.symptoms.length) {
      const tags = entry.symptoms
        .filter(Boolean)
        .map((s) => {
          const translated = t('symptom.' + s);
          return translated && translated !== 'symptom.' + s ? translated : String(s);
        });
      if (tags.length) parts.push(tags.join(', '));
    }
    if (entry.feeling && String(entry.feeling).trim()) {
      parts.push(String(entry.feeling).trim());
    }
    return parts.length ? parts.join(' — ') : '—';
  }

  function buildRowData(entry, bcp47, t) {
    const e = entry && typeof entry === 'object' ? entry : {};
    const peakNum = formatNumber(e.peak, bcp47, 0);
    const endNum = formatNumber(e.end, bcp47, 0);
    const dropRaw = (e.drop === null || e.drop === undefined || e.drop === '') ? NaN : Number(e.drop);
    const dropNum = Number.isFinite(dropRaw) ? formatNumber(Math.abs(dropRaw), bcp47, 0) : null;
    const tempRaw = e.weather && e.weather.temperatureC !== null && e.weather.temperatureC !== undefined
      ? formatNumber(e.weather.temperatureC, bcp47, 1)
      : null;

    return {
      date: formatDateTime(e.at, bcp47),
      peak: peakNum !== null ? peakNum + ' bpm' : '—',
      recovery1min: endNum !== null ? endNum + ' bpm' : '—',
      drop: dropNum !== null ? (dropRaw >= 0 ? '−' : '+') + dropNum + ' bpm' : '—',
      temperature: tempRaw !== null ? tempRaw + ' °C' : '—',
      position: formatPosition(e.position, t),
      symptoms: formatSymptoms(e, t),
    };
  }

  function buildPrintSheetHtml(opts) {
    const o = opts || {};
    const t = typeof o.t === 'function' ? o.t : (k) => k;
    const bcp47 = toBcp47(o.locale);
    const period = o.period || 'last10';
    const filtered = filterEntries(o.entries, period, o.nowMs);
    const generatedStr = formatDateTime(Number.isFinite(o.nowMs) ? o.nowMs : Date.now(), bcp47);
    const patient = o.patientName && String(o.patientName).trim()
      ? String(o.patientName).trim()
      : '—';
    const appLabel = o.appVersion || 'HR60Play v0.1.0';

    const rowsHtml = filtered.length === 0
      ? `<tr><td colspan="7" class="ps-empty-cell">${escapeHtml(t('summary.empty'))}</td></tr>`
      : filtered.map((entry) => {
          const r = buildRowData(entry, bcp47, t);
          return `<tr>
            <td>${escapeHtml(r.date)}</td>
            <td><strong>${escapeHtml(r.peak)}</strong></td>
            <td><strong>${escapeHtml(r.recovery1min)}</strong></td>
            <td><strong>${escapeHtml(r.drop)}</strong></td>
            <td>${escapeHtml(r.temperature)}</td>
            <td>${escapeHtml(r.position)}</td>
            <td>${escapeHtml(r.symptoms)}</td>
          </tr>`;
        }).join('');

    return `
      <table class="ps-table" aria-label="${escapeHtml(t('summary.title'))}">
        <thead class="ps-repeat-head">
          <tr>
            <th colspan="7" class="ps-banner-cell">
              <div class="ps-header-box">
                <h1 class="ps-title">${escapeHtml(t('summary.title'))}</h1>
                <p class="ps-subtitle">${escapeHtml(t('summary.subtitle'))}</p>
                <div class="ps-meta">
                  <span><strong>${escapeHtml(t('summary.patientLabel'))}:</strong> ${escapeHtml(patient)}</span>
                  <span><strong>${escapeHtml(t('summary.generatedAt'))}:</strong> ${escapeHtml(generatedStr)}</span>
                </div>
              </div>
            </th>
          </tr>
          <tr class="ps-col-row">
            <th scope="col">${escapeHtml(t('summary.col.date'))}</th>
            <th scope="col">${escapeHtml(t('summary.col.peak'))}</th>
            <th scope="col">${escapeHtml(t('summary.col.recovery1min'))}</th>
            <th scope="col">${escapeHtml(t('summary.col.drop'))}</th>
            <th scope="col">${escapeHtml(t('summary.col.temperature'))}</th>
            <th scope="col">${escapeHtml(t('summary.col.position'))}</th>
            <th scope="col">${escapeHtml(t('summary.col.symptoms'))}</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      <footer class="ps-footer">
        <p>${escapeHtml(t('summary.footer'))}</p>
        <p class="ps-app-ver">${escapeHtml(appLabel)}</p>
      </footer>
    `;
  }

  function buildShareText(opts) {
    const o = opts || {};
    const t = typeof o.t === 'function' ? o.t : (k) => k;
    const bcp47 = toBcp47(o.locale);
    const period = o.period || 'last10';
    const filtered = filterEntries(o.entries, period, o.nowMs);
    const generatedStr = formatDateTime(Number.isFinite(o.nowMs) ? o.nowMs : Date.now(), bcp47);
    const patient = o.patientName && String(o.patientName).trim()
      ? String(o.patientName).trim()
      : '—';

    const lines = [
      '*' + t('summary.title') + '*',
      t('summary.subtitle'),
      t('summary.patientLabel') + ': ' + patient,
      t('summary.generatedAt') + ': ' + generatedStr,
      '',
    ];

    if (filtered.length === 0) {
      lines.push(t('summary.empty'));
    } else {
      filtered.forEach((entry, idx) => {
        const r = buildRowData(entry, bcp47, t);
        lines.push(
          (idx + 1) + '. ' + r.date +
          ' | ' + t('summary.col.peak') + ': ' + r.peak +
          ' | ' + t('summary.col.recovery1min') + ': ' + r.recovery1min +
          ' | ' + t('summary.col.drop') + ': ' + r.drop +
          (r.temperature !== '—' ? ' | ' + t('summary.col.temperature') + ': ' + r.temperature : '') +
          (r.position !== '—' ? ' | ' + t('summary.col.position') + ': ' + r.position : '') +
          (r.symptoms !== '—' ? ' | ' + t('summary.col.symptoms') + ': ' + r.symptoms : '')
        );
      });
    }

    lines.push('', t('summary.footer'));
    return lines.join('\n');
  }

  return {
    toBcp47,
    filterEntries,
    formatDateTime,
    buildRowData,
    buildPrintSheetHtml,
    buildShareText,
  };
});
