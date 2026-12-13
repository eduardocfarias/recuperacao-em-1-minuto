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
    const appLabel = o.appVersion || 'HR60 v0.1.0';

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

  function drawRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/);
    const out = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) out.push(line);
    return out;
  }

  function drawEcgWave(ctx, cx, cy, w, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    const x0 = cx - w / 2;
    ctx.moveTo(x0, cy);
    ctx.lineTo(x0 + w * 0.25, cy);
    ctx.lineTo(x0 + w * 0.34, cy - 10);
    ctx.lineTo(x0 + w * 0.42, cy + 14);
    ctx.lineTo(x0 + w * 0.52, cy - 22);
    ctx.lineTo(x0 + w * 0.62, cy + 12);
    ctx.lineTo(x0 + w * 0.72, cy);
    ctx.lineTo(x0 + w, cy);
    ctx.stroke();
    ctx.restore();
  }

  function renderSummaryCardCanvas(opts) {
    if (typeof document === 'undefined') return null;
    const o = opts || {};
    const t = typeof o.t === 'function' ? o.t : (k) => k;
    const bcp47 = toBcp47(o.locale);
    const period = o.period || 'last10';
    const filtered = filterEntries(o.entries, period, o.nowMs).slice(0, 10);
    const generatedStr = formatDateTime(Number.isFinite(o.nowMs) ? o.nowMs : Date.now(), bcp47);
    const patient = o.patientName && String(o.patientName).trim()
      ? String(o.patientName).trim()
      : '—';

    const W = 1080;
    const extraRows = filtered.length > 1 ? filtered.length - 1 : 0;
    const historyBlockH = extraRows > 0 ? 110 + extraRows * 58 : 0;
    const H = 1220 + historyBlockH;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const fontStack = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif';

    // Fundo gradiente escuro estilo HR60
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#021324');
    bg.addColorStop(0.45, '#04273b');
    bg.addColorStop(1, '#02101d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Brilho suave de fundo
    const glow = ctx.createRadialGradient(W * 0.35, 140, 20, W * 0.35, 140, 420);
    glow.addColorStop(0, 'rgba(16, 245, 168, 0.14)');
    glow.addColorStop(1, 'rgba(16, 245, 168, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 600);

    // 1. Cabeçalho da marca HR60
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 72px ' + fontStack;
    ctx.fillText('HR', 96, 152);
    ctx.fillStyle = '#10f5a8';
    ctx.fillText('60', 202, 152);
    drawEcgWave(ctx, 210, 82, 120, '#10f5a8');

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 20px ' + fontStack;
    ctx.fillText('HEART RATE', 96, 184);
    ctx.fillStyle = '#10f5a8';
    ctx.fillText('RECOVERY', 238, 184);

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(475, 86);
    ctx.lineTo(475, 188);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 700 32px ' + fontStack;
    ctx.fillText('One Minute.', 510, 128);
    ctx.fillStyle = '#10f5a8';
    ctx.fillText('One Heart.', 712, 128);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('One', 510, 172);
    ctx.fillStyle = '#10f5a8';
    ctx.fillText('Metric.', 584, 172);

    // 2. Caixa do Título + Aviso
    drawRoundRect(ctx, 56, 232, W - 112, 140, 26);
    ctx.fillStyle = 'rgba(4, 24, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px ' + fontStack;
    ctx.fillText(t('summary.title'), 92, 288, W - 184);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'italic 500 25px ' + fontStack;
    ctx.fillText(t('summary.subtitle'), 92, 336, W - 184);

    // 3. Paciente & Data de geração
    drawRoundRect(ctx, 56, 396, W - 112, 76, 22);
    ctx.fillStyle = 'rgba(4, 24, 42, 0.65)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 24px ' + fontStack;
    ctx.fillText(t('summary.patientLabel') + ': ' + patient, 92, 443, 420);
    ctx.fillText(t('summary.generatedAt') + ': ' + generatedStr, 530, 443, 460);

    // 4. Card principal do treino mais recente
    const cardY = 510;
    const cardH = 340;
    drawRoundRect(ctx, 56, cardY, W - 112, cardH, 28);
    ctx.fillStyle = 'rgba(5, 34, 56, 0.88)';
    ctx.fill();
    const borderGrad = ctx.createLinearGradient(56, cardY, W - 56, cardY + cardH);
    borderGrad.addColorStop(0, '#38bdf8');
    borderGrad.addColorStop(1, '#10f5a8');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Aba superior "Resumo do Treino"
    drawRoundRect(ctx, 56, cardY - 24, 360, 56, 28);
    const pillGrad = ctx.createLinearGradient(56, 0, 416, 0);
    pillGrad.addColorStop(0, '#0ea5e9');
    pillGrad.addColorStop(1, '#10f5a8');
    ctx.fillStyle = pillGrad;
    ctx.fill();
    ctx.fillStyle = '#021324';
    ctx.font = '800 24px ' + fontStack;
    ctx.fillText(t('summary.cardHighlight'), 88, cardY + 12, 300);

    if (filtered.length === 0) {
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 32px ' + fontStack;
      ctx.textAlign = 'center';
      ctx.fillText(t('summary.empty'), W / 2, cardY + 185);
      ctx.textAlign = 'left';
    } else {
      const latest = buildRowData(filtered[0], bcp47, t);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 21px ' + fontStack;
      ctx.textAlign = 'right';
      ctx.fillText(latest.date, W - 90, cardY + 38);

      const cols = [
        { label: t('summary.col.peak'), val: latest.peak.replace(' bpm', ''), unit: latest.peak === '—' ? '' : 'bpm', color: '#ffffff', wave: true },
        { label: t('summary.col.recovery1min'), val: latest.recovery1min.replace(' bpm', ''), unit: latest.recovery1min === '—' ? '' : 'bpm', color: '#ffffff', wave: true },
        { label: t('summary.col.drop'), val: latest.drop.replace(' bpm', ''), unit: latest.drop === '—' ? '' : 'bpm', color: '#10f5a8', arrow: true },
        { label: t('summary.col.temperature'), val: latest.temperature.replace(' °C', ''), unit: latest.temperature === '—' ? '' : '°C', color: '#ffffff' },
        { label: t('summary.col.symptoms'), val: latest.symptoms, unit: '', color: '#10f5a8', isSym: true },
      ];

      const colW = (W - 140) / 5;
      cols.forEach((c, idx) => {
        const cx = 70 + colW * idx + colW / 2;
        if (idx > 0) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(70 + colW * idx, cardY + 75);
          ctx.lineTo(70 + colW * idx, cardY + cardH - 35);
          ctx.stroke();
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 20px ' + fontStack;
        ctx.fillText(c.label, cx, cardY + 102, colW - 16);

        if (c.isSym) {
          ctx.fillStyle = c.color;
          ctx.font = '700 24px ' + fontStack;
          const symLines = wrapLines(ctx, c.val, colW - 22).slice(0, 3);
          symLines.forEach((ln, li) => {
            ctx.fillText(ln, cx, cardY + 172 + li * 30, colW - 18);
          });
        } else {
          ctx.fillStyle = c.color;
          ctx.font = '800 58px ' + fontStack;
          ctx.fillText(c.val, cx, cardY + 184, colW - 18);
          if (c.unit) {
            ctx.fillStyle = '#e2e8f0';
            ctx.font = '600 24px ' + fontStack;
            ctx.fillText(c.unit, cx, cardY + 224);
          }
          if (c.wave) {
            drawEcgWave(ctx, cx, cardY + 278, 92, '#38bdf8');
          } else if (c.arrow) {
            ctx.strokeStyle = '#10f5a8';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, cardY + 278, 22, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx, cardY + 266);
            ctx.lineTo(cx, cardY + 289);
            ctx.moveTo(cx - 8, cardY + 281);
            ctx.lineTo(cx, cardY + 289);
            ctx.lineTo(cx + 8, cardY + 281);
            ctx.stroke();
          }
        }
      });
      ctx.textAlign = 'left';
    }

    // 5. Histórico dos testes anteriores (se houver 2+)
    let nextY = cardY + cardH + 28;
    if (extraRows > 0) {
      const hBoxH = historyBlockH - 22;
      drawRoundRect(ctx, 56, nextY, W - 112, hBoxH, 24);
      ctx.fillStyle = 'rgba(4, 24, 42, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#10f5a8';
      ctx.font = '800 22px ' + fontStack;
      ctx.fillText(t('summary.cardHistory'), 86, nextY + 42);

      filtered.slice(1).forEach((entry, idx) => {
        const r = buildRowData(entry, bcp47, t);
        const ry = nextY + 86 + idx * 56;
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 20px ' + fontStack;
        ctx.fillText(r.date, 86, ry, 210);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(r.peak + ' → ' + r.recovery1min, 310, ry, 230);
        ctx.fillStyle = '#10f5a8';
        ctx.font = '800 20px ' + fontStack;
        ctx.fillText(r.drop, 555, ry, 125);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 19px ' + fontStack;
        ctx.fillText(r.temperature + ' · ' + r.symptoms, 695, ry, 300);
      });
      nextY += hBoxH + 26;
    }

    // 6. Aviso educativo no rodapé
    drawRoundRect(ctx, 56, nextY, W - 112, 138, 22);
    ctx.fillStyle = 'rgba(4, 24, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(106, nextY + 69, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 26px ' + fontStack;
    ctx.textAlign = 'center';
    ctx.fillText('i', 106, nextY + 78);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'italic 500 22px ' + fontStack;
    const footerLines = wrapLines(ctx, t('summary.footer'), W - 210).slice(0, 3);
    footerLines.forEach((ln, li) => {
      ctx.fillText(ln, 152, nextY + 48 + li * 32);
    });

    // 7. Rodapé final HR60
    const botY = H - 64;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px ' + fontStack;
    ctx.fillText('HR60', W / 2, botY - 26);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px ' + fontStack;
    ctx.fillText(t('summary.tagline'), W / 2, botY + 8);
    ctx.textAlign = 'left';

    return canvas;
  }

  function summaryCardToBlob(opts) {
    return new Promise((resolve, reject) => {
      try {
        const canvas = renderSummaryCardCanvas(opts);
        if (!canvas || typeof canvas.toBlob !== 'function') {
          reject(new Error('canvas-unavailable'));
          return;
        }
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('blob-empty'));
        }, 'image/png');
      } catch (err) {
        reject(err);
      }
    });
  }

  return {
    toBcp47,
    filterEntries,
    formatDateTime,
    buildRowData,
    buildPrintSheetHtml,
    buildShareText,
    renderSummaryCardCanvas,
    summaryCardToBlob,
  };
});
