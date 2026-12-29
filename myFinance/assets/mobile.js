(function () {
  const THEME_STORAGE = 'myfinance-mobile-theme';
  const DAYS_KR = ['일', '월', '화', '수', '목', '금', '토'];

  const body = document.body;
  const pageMode = body.dataset.page || 'index';
  const targetDate = body.dataset.date || '';
  const rootPath = body.dataset.root || './';

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    if (!url || typeof url !== 'string') return null;
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return null;
  }

  function formatDateKr(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = DAYS_KR[dt.getUTCDay()] || '';
    return `${iso} (${dow})`;
  }

  function fmtNum(val) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return '-';
    const n = Number(val);
    if (Math.abs(n) >= 1000) return n.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
    return n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  }

  function fmtPct(val, digits = 1) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return '-';
    const n = Number(val);
    const cleaned = Math.abs(n) < 0.05 && digits === 1 ? 0 : n;
    const sign = cleaned > 0 ? '+' : '';
    return `${sign}${cleaned.toFixed(digits)}%`;
  }

  function pctCls(val) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return '';
    const n = Number(val);
    if (Math.abs(n) < 0.05) return '';
    return n > 0 ? 'c-up' : 'c-down';
  }

  function getTheme() {
    return document.documentElement.getAttribute('data-theme') || 'light';
  }

  function setTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_STORAGE, t); } catch {}
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.textContent = t === 'dark' ? '라이트' : '다크';
  }

  function initTheme() {
    let saved = 'light';
    try { saved = localStorage.getItem(THEME_STORAGE) || 'light'; } catch {}
    setTheme(saved);
  }

  async function fetchJson(relPath) {
    const res = await fetch(`${rootPath}${relPath}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`데이터를 불러올 수 없습니다 (${res.status})`);
    return res.json();
  }

  function sparklineSvg(points, strokeColor, fillColor) {
    if (!Array.isArray(points) || points.length < 2) return '';
    const vals = points.map((p) => Number(p.value)).filter(Number.isFinite);
    if (vals.length < 2) return '';
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const w = 160;
    const h = 24;
    const pad = 2;
    const coords = vals.map((v, idx) => {
      const x = (idx / (vals.length - 1)) * w;
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return [x.toFixed(1), y.toFixed(1)];
    });
    const poly = coords.map((c) => `${c[0]},${c[1]}`).join(' ');
    const area = `0,${h} ${poly} ${w},${h}`;
    return `<svg class="m-spark-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <polygon points="${area}" fill="${fillColor}" />
      <polyline points="${poly}" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
    </svg>`;
  }

  function etfCompareSvg(rows, theme) {
    const valid = rows.filter((r) => Array.isArray(r.series) && r.series.length >= 2);
    if (valid.length === 0) return '';
    const sliceLen = 22;
    const normalizedRows = valid.map((r) => {
      const sliced = r.series.slice(-sliceLen);
      const base = Number(sliced[0]?.pct ?? 0);
      return {
        ...r,
        dates: sliced.map((p) => String(p.date || '').slice(5)),
        vals: sliced.map((p) => Math.round((Number(p.pct) - base) * 100) / 100),
      };
    });
    const allVals = normalizedRows.flatMap((r) => r.vals);
    allVals.push(0);
    const min = Math.min(...allVals);
    const max = Math.max(...allVals);
    const span = max - min || 1;
    const w = 340;
    const h = 152;
    const left = 36;
    const right = 10;
    const top = 12;
    const bottom = 24;
    const plotW = w - left - right;
    const plotH = h - top - bottom;
    const yFor = (v) => top + (1 - (v - min) / span) * plotH;
    const muted = theme === 'dark' ? '#CBD5E1' : '#334155';
    const grid = theme === 'dark' ? 'rgba(226,232,240,0.14)' : 'rgba(15,23,42,0.14)';

    const ticks = [max, (max + min) / 2, min];
    const gridHtml = ticks
      .map((t) => {
        const y = yFor(t).toFixed(1);
        return `<line x1="${left}" y1="${y}" x2="${w - right}" y2="${y}" stroke="${grid}" stroke-width="1" />
                <text x="${left - 4}" y="${Number(y) + 3.5}" text-anchor="end" font-size="9.5" font-weight="700" fill="${muted}">${t.toFixed(0)}%</text>`;
      })
      .join('');

    const zeroY = yFor(0).toFixed(1);
    const zeroLine = `<line x1="${left}" y1="${zeroY}" x2="${w - right}" y2="${zeroY}" stroke="${muted}" stroke-dasharray="3 3" stroke-width="1" opacity="0.6" />`;

    const dates = normalizedRows[0].dates;
    const xIdx = [0, Math.floor((dates.length - 1) / 2), dates.length - 1];
    const xLabels = xIdx
      .map((idx) => {
        const x = left + (idx / Math.max(1, dates.length - 1)) * plotW;
        return `<text x="${x.toFixed(1)}" y="${h - 6}" text-anchor="${idx === 0 ? 'start' : idx === dates.length - 1 ? 'end' : 'middle'}" font-size="9.5" font-weight="700" fill="${muted}">${esc(dates[idx] || '')}</text>`;
      })
      .join('');

    const lines = normalizedRows
      .map((r) => {
        const pts = r.vals
          .map((v, i) => {
            const x = left + (i / Math.max(1, r.vals.length - 1)) * plotW;
            const y = yFor(v);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ');
        return `<polyline points="${pts}" fill="none" stroke="${r.color}" stroke-width="${r.isPrimary ? '2.6' : '1.9'}" stroke-linejoin="round" stroke-linecap="round" />`;
      })
      .join('');

    return `<div class="m-chart-wrap"><svg viewBox="0 0 ${w} ${h}" width="100%" height="156" role="img" aria-label="ETF 1개월 상대 추이 차트">${gridHtml}${zeroLine}${lines}${xLabels}</svg></div>`;
  }

  function renderLinks(primaryUrl, primaryLabel, extras) {
    const links = [];
    const p = safeUrl(primaryUrl);
    if (p) {
      links.push(`<a class="m-link-btn" href="${esc(p)}" target="_blank" rel="noopener noreferrer">${esc(primaryLabel || '근거 원문')} ↗</a>`);
    }
    for (const ex of extras || []) {
      const u = safeUrl(ex?.url);
      if (u) {
        links.push(`<a class="m-link-btn" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(ex.title || '추가 참고')} ↗</a>`);
      }
    }
    if (links.length === 0) return '';
    return `<div class="m-link-row">${links.join('')}</div>`;
  }

  function renderSectorCard(item, mode) {
    const isDip = mode === 'dip_buy';
    const isPromising = mode === 'promising';
    const cls = isDip ? 'sc-dip' : isPromising ? 'sc-promising' : 'sc-avoid';
    const trendBadge = isDip ? 'b-blue' : isPromising ? 'b-ok' : 'b-bad';
    const stanceBadge = item.stance === '안정' ? 'b-ok' : 'b-blue';
    const etfLine = String(item.representative_etf || '').includes(item.ticker || '')
      ? item.representative_etf
      : `${item.representative_etf || ''} (${item.ticker || ''})`;

    let metricsHtml = '';
    if (isDip) {
      metricsHtml = `
        <div class="m-metrics-grid num">
          <div class="m-metric-cell">
            <span class="m-metric-label">RSI(14)</span>
            <span class="m-metric-val ${(item.rsi_14 ?? 50) <= 45 ? 'c-up' : ''}">${item.rsi_14 != null ? Number(item.rsi_14).toFixed(1) : '-'}</span>
          </div>
          <div class="m-metric-cell">
            <span class="m-metric-label">52주 고점대비</span>
            <span class="m-metric-val ${(item.drawdown_52w ?? 0) <= -8 ? 'c-down' : ''}">${fmtPct(item.drawdown_52w ?? item.drawdown_3m)}</span>
          </div>
          <div class="m-metric-cell">
            <span class="m-metric-label">52주 위치</span>
            <span class="m-metric-val ${(item.range_52w_pct ?? 50) <= 45 ? 'c-up' : ''}">${item.range_52w_pct != null ? `${Number(item.range_52w_pct).toFixed(0)}%` : '-'}</span>
          </div>
          <div class="m-metric-cell">
            <span class="m-metric-label">1개월</span>
            <span class="m-metric-val ${pctCls(item.return_1m)}">${fmtPct(item.return_1m)}</span>
          </div>
          <div class="m-metric-cell">
            <span class="m-metric-label">3개월</span>
            <span class="m-metric-val ${pctCls(item.return_3m)}">${fmtPct(item.return_3m)}</span>
          </div>
          <div class="m-metric-cell">
            <span class="m-metric-label">연환산 변동성</span>
            <span class="m-metric-val">${item.volatility_3m != null ? `${Number(item.volatility_3m).toFixed(1)}%` : '-'}</span>
          </div>
        </div>`;
    } else {
      const ddVal = !isPromising && item.drawdown_52w != null ? item.drawdown_52w : item.drawdown_3m;
      const ddLabel = !isPromising && item.drawdown_52w != null ? '52주 고점대비' : '3M 고점대비';
      metricsHtml = `
        <div class="m-metrics-grid num">
          <div class="m-metric-cell">
            <span class="m-metric-label">1주</span>
            <span class="m-metric-val ${pctCls(item.return_1w)}">${fmtPct(item.return_1w)}</span>
          </div>
          <div class="m-metric-cell">
            <span class="m-metric-label">1개월</span>
            <span class="m-metric-val ${pctCls(item.return_1m)}">${fmtPct(item.return_1m)}</span>
          </div>
          <div class="m-metric-cell">
            <span class="m-metric-label">3개월</span>
            <span class="m-metric-val ${pctCls(item.return_3m)}">${fmtPct(item.return_3m)}</span>
          </div>
          <div class="m-metric-cell">
            <span class="m-metric-label">${ddLabel}</span>
            <span class="m-metric-val ${(ddVal ?? 0) <= -8 ? 'c-down' : ''}">${fmtPct(ddVal)}</span>
          </div>
          <div class="m-metric-cell">
            <span class="m-metric-label">연환산 변동성</span>
            <span class="m-metric-val">${item.volatility_3m != null ? `${Number(item.volatility_3m).toFixed(1)}%` : '-'}</span>
          </div>
          <div class="m-metric-cell">
            <span class="m-metric-label">지표 티커</span>
            <span class="m-metric-val">${esc(item.ticker)}</span>
          </div>
        </div>`;
    }

    const entryHtml =
      isDip && item.entry_plan
        ? `<div class="m-callout co-entry"><strong>분할 매수 전략</strong> ${esc(item.entry_plan)}</div>`
        : '';

    const riskTitle = isDip ? '유의할 리스크 · 유보 조건' : isPromising ? '유의할 리스크' : '바닥 확인 조건';

    return `<article class="m-sector-card ${cls}">
      <div class="m-sector-name">${esc(item.sector_name)}</div>
      <div class="m-badge-row">
        <span class="m-badge ${stanceBadge}">${esc(item.stance)}</span>
        <span class="m-badge ${trendBadge}">${esc(item.trend_label)}</span>
      </div>
      <div class="m-sub num">대표 지표 ETF ${esc(etfLine)}</div>
      ${metricsHtml}
      <p class="m-body-text">${esc(item.thesis)}</p>
      ${entryHtml}
      <div class="m-callout"><strong>${riskTitle}</strong> ${esc(item.risk_counterpoint)}</div>
      ${renderLinks(item.source_url, item.source_label || '근거 기사')}
    </article>`;
  }

  function renderIndexContent(indexData) {
    const app = document.getElementById('app');
    const sorted = [...(indexData?.items || [])].sort((a, b) => String(b.briefing_date).localeCompare(String(a.briefing_date)));
    if (sorted.length === 0) {
      app.innerHTML = `<div class="m-card"><p class="m-body-text">등록된 데일리 브리핑이 아직 없습니다.</p></div>`;
      return;
    }

    const latest = sorted[0];
    const heroHtml = `
      <a class="m-hero-date" href="./${esc(latest.briefing_date)}/">
        <div class="m-date-item-top">
          <span class="m-badge b-blue">최신 브리핑</span>
          <span class="m-date-label num">${esc(formatDateKr(latest.briefing_date))}</span>
        </div>
        <h1 class="m-headline">${esc(latest.headline || '오늘의 글로벌 시장 판세')}</h1>
        ${latest.summary ? `<p class="m-body-text">${esc(latest.summary)}</p>` : ''}
        <div class="m-badge-row num">
          ${latest.dip_count ? `<span class="m-badge b-blue">저점매수 ${latest.dip_count}</span>` : ''}
          ${latest.alert_count ? `<span class="m-badge b-warn">부동산·금리 ${latest.alert_count}</span>` : ''}
          ${latest.interest_count ? `<span class="m-badge b-ok">관심사 ${latest.interest_count}</span>` : ''}
        </div>
        <div class="m-primary-btn" style="display:flex;align-items:center;justify-content:center;text-decoration:none;margin-top:4px;">
          ${esc(latest.briefing_date)} 브리핑 열기 →
        </div>
      </a>`;

    const listHtml = sorted
      .map(
        (item, idx) => `
      <a class="m-date-item" href="./${esc(item.briefing_date)}/">
        <div class="m-date-item-top">
          <span class="m-date-label num">${esc(formatDateKr(item.briefing_date))}</span>
          <span class="m-open-chip">${idx === 0 ? '최신 보기 →' : '보기 →'}</span>
        </div>
        <div class="m-body-text" style="font-weight:700;">${esc(item.headline || item.summary || '브리핑 요약')}</div>
        <div class="m-badge-row num">
          ${item.dip_count ? `<span class="m-badge b-blue">저점매수 ${item.dip_count}</span>` : ''}
          ${item.alert_count ? `<span class="m-badge b-warn">부동산·금리 ${item.alert_count}</span>` : ''}
          ${item.interest_count ? `<span class="m-badge b-ok">관심사 ${item.interest_count}</span>` : ''}
        </div>
      </a>`,
      )
      .join('');

    app.innerHTML = `
      <section class="m-section">
        ${heroHtml}
      </section>
      <section class="m-section">
        <div class="m-card-head">
          <h2 class="m-sec-title">날짜별 브리핑 목록</h2>
          <span class="m-sub num">총 ${sorted.length}일 누적</span>
        </div>
        <div class="m-date-list">${listHtml}</div>
        ${indexData?.updated_at ? `<div class="m-sub num" style="text-align:center;margin-top:6px;">최근 반영 ${esc(indexData.updated_at.slice(0, 16).replace('T', ' '))} UTC</div>` : ''}
      </section>`;
  }

  function renderBriefingContent(briefing, indexData) {
    const app = document.getElementById('app');
    const titleEl = document.querySelector('.m-date-title');
    if (titleEl && briefing.briefing_date) {
      titleEl.textContent = formatDateKr(briefing.briefing_date);
    }

    const theme = getTheme();
    const green = theme === 'dark' ? '#86EFAC' : '#14532D';
    const greenFill = theme === 'dark' ? 'rgba(134,239,172,0.22)' : 'rgba(20,83,45,0.16)';
    const red = theme === 'dark' ? '#FDA4AF' : '#991B1B';
    const redFill = theme === 'dark' ? 'rgba(253,164,175,0.22)' : 'rgba(153,27,27,0.16)';
    const amber = theme === 'dark' ? '#FDE047' : '#78350F';
    const amberFill = theme === 'dark' ? 'rgba(253,224,71,0.22)' : 'rgba(120,53,15,0.16)';
    const blue = theme === 'dark' ? '#93C5FD' : '#1E3A8A';
    const blueFill = theme === 'dark' ? 'rgba(147,197,253,0.20)' : 'rgba(30,58,138,0.15)';

    // 1. Macro Stat Tiles (2-col mobile grid)
    const tickers = briefing.macro_pulse?.tickers || [];
    const statsHtml = tickers
      .map((t) => {
        const isFx = t.group === 'fx' || t.unit === '원';
        const pct = Number(t.change_pct ?? 0);
        const chg = Number(t.change_value ?? 0);
        let text = '';
        let cls = 'c-blue';
        let stroke = blue;
        let fill = blueFill;
        if (isFx) {
          text = t.change_value != null ? `${chg > 0 ? '+' : ''}${chg.toFixed(1)}원` : fmtPct(pct, 2);
          cls = chg > 0 ? 'c-warn' : 'c-up';
          stroke = chg > 0 ? amber : green;
          fill = chg > 0 ? amberFill : greenFill;
        } else {
          text = fmtPct(pct, 2);
          if (pct < 0) { cls = 'c-down'; stroke = red; fill = redFill; }
          else if (pct > 0) { cls = 'c-up'; stroke = green; fill = greenFill; }
        }
        return `<div class="m-stat-tile">
          <div class="m-st-top">
            <span class="m-st-name">${esc(t.label)}</span>
            <span class="m-st-chg num ${cls}">${esc(text)}</span>
          </div>
          <div class="m-st-val num">${esc(fmtNum(t.value))}</div>
          ${sparklineSvg(t.sparkline, stroke, fill)}
        </div>`;
      })
      .join('');

    const macroSources = (briefing.macro_pulse?.sources || [])
      .map((s) => {
        const u = safeUrl(s.url);
        return u ? `<a class="m-link-btn" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s.title || '시황 기사')} ↗</a>` : '';
      })
      .join('');

    const macroBullets = (briefing.macro_pulse?.key_points || []).map((kp) => `<li>${esc(kp)}</li>`).join('');

    // 2. Primary ETF Comparison + Theme Deployment Directions
    const etfs = briefing.etf_diagnoses || [];
    const primaryEtf = etfs[0];
    const benchmarks = briefing.macro_pulse?.benchmarks || [];
    const compareRows = [
      ...etfs.map((e) => {
        const isNeg = String(e.signal_state || '').includes('역풍') || Number(e.return_1m ?? 0) < 0;
        return {
          name: e.name,
          color: isNeg ? red : green,
          return_1d: e.return_1d,
          return_1m: e.return_1m,
          source_label: e.source_label || '관련 기사',
          source_url: e.source_url,
          series: e.series || [],
          isPrimary: true,
        };
      }),
      ...benchmarks.map((b, i) => ({
        name: b.name,
        color: i === 0 ? blue : amber,
        return_1d: b.return_1d,
        return_1m: b.return_1m,
        source_label: b.source_label || '관련 리포트',
        source_url: b.source_url,
        series: b.series || [],
        isPrimary: false,
      })),
    ];

    const legendRowsHtml = compareRows
      .map((r) => {
        const u = safeUrl(r.source_url);
        return `<div class="m-legend-row">
          <div class="m-lg-left">
            <span class="m-lg-dot" style="background:${r.color};"></span>
            <div>
              <div class="m-lg-name">${esc(r.name)}</div>
              ${u ? `<a class="m-sub" style="color:var(--m-blue);text-decoration:none;" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(r.source_label)} ↗</a>` : ''}
            </div>
          </div>
          <div class="m-lg-nums num">
            <span class="${Number(r.return_1d ?? 0) < 0 ? 'c-down' : 'c-up'}">1D ${fmtPct(r.return_1d, 2)}</span>
            <span class="${Number(r.return_1m ?? 0) < 0 ? 'c-down' : 'c-up'}">1M ${fmtPct(r.return_1m, 2)}</span>
          </div>
        </div>`;
      })
      .join('');

    const sigCls = primaryEtf
      ? String(primaryEtf.signal_state || '').includes('역풍')
        ? 'b-bad'
        : String(primaryEtf.signal_state || '').includes('우호')
          ? 'b-ok'
          : 'b-warn'
      : 'b-warn';

    const dirsHtml = (briefing.deployment_directions || [])
      .map((d) => {
        const score = Math.max(4, Math.min(100, Number(d.score || 50)));
        const fillCol =
          d.stance === '관찰' && score < 55
            ? amber
            : score >= 75
              ? green
              : score >= 65
                ? blue
                : score >= 45
                  ? amber
                  : red;
        const scoreCls = score >= 70 ? 'c-up' : score >= 45 ? 'c-warn' : 'c-down';
        return `<div class="m-bar-item">
          <div class="m-bar-head">
            <div>
              <div class="m-bar-name">${esc(d.theme_name)}</div>
              ${d.stance ? `<span class="m-badge ${d.stance === '안정' ? 'b-ok' : d.stance === '성장' ? 'b-blue' : 'b-warn'}" style="margin-top:4px;">${esc(d.stance)}</span>` : ''}
            </div>
            <strong class="num ${scoreCls}" style="font-size:15px;">${score}점</strong>
          </div>
          <div class="m-bar-track"><div class="m-bar-fill" style="width:${score}%;background:${fillCol};"></div></div>
          ${d.summary ? `<div class="m-sub" style="color:var(--m-text);font-weight:500;">${esc(d.summary)}</div>` : ''}
          ${renderLinks(d.source_url, d.source_label || '근거 원문')}
        </div>`;
      })
      .join('');

    // 3. ETF Sector Outlook (3-tier)
    const outlook = briefing.etf_sector_outlook || {};
    const dipSectors = outlook.dip_buy_sectors || [];
    const promSectors = outlook.promising_sectors || [];
    const avoidSectors = outlook.avoid_sectors || [];

    // 4. Real Estate & Rates Market Updates + 14-day State Timeline
    const alerts = briefing.material_alerts || [];
    const alertsHtml = alerts
      .map((a) => {
        const bCls = a.tone === 'ok' ? 'b-ok' : a.tone === 'bad' ? 'b-bad' : a.tone === 'warn' ? 'b-warn' : 'b-blue';
        const pts = (a.key_points || []).map((kp) => `<li>${esc(kp)}</li>`).join('');
        return `<article class="m-sector-card ${a.tone === 'ok' ? 'sc-promising' : a.tone === 'bad' ? 'sc-avoid' : 'sc-dip'}">
          <div class="m-badge-row">
            <span class="m-badge ${bCls}">${esc(a.asset_name)}</span>
            ${a.source_type ? `<span class="m-badge b-muted">${esc(a.source_type)}</span>` : ''}
          </div>
          <div class="m-sector-name">${esc(a.title)}</div>
          <p class="m-body-text">${esc(a.summary)}</p>
          ${pts ? `<ul class="m-bullets">${pts}</ul>` : ''}
          ${a.impact ? `<div class="m-callout co-entry"><strong>체크 포인트</strong> ${esc(a.impact)}</div>` : ''}
          ${renderLinks(a.source_url, a.source_label || '원문 기사', a.extra_links)}
        </article>`;
      })
      .join('');

    const tracks = briefing.state_timeline || [];
    const timelineHtml = tracks
      .map(
        (tr) => `<div>
          <div class="m-sub" style="color:var(--m-strong);font-weight:800;">${esc(tr.name)}</div>
          <div class="m-tl-bar">
            ${(tr.segments || [])
              .map((seg) => `<div class="m-tl-seg tl-${esc(seg.tone || 'muted')}" style="width:${Number(seg.width_pct || 0)}%;">${esc(seg.label)}</div>`)
              .join('')}
          </div>
        </div>`,
      )
      .join('');

    // 5. Curated Interests
    const interests = briefing.interest_updates || [];
    const interestsHtml = interests
      .map((u) => {
        const bCls =
          u.severity === 'bad' || String(u.topic).includes('해킹')
            ? 'b-bad'
            : u.severity === 'ok' || String(u.topic).toLowerCase().includes('github')
              ? 'b-ok'
              : u.severity === 'warn' || String(u.topic).includes('트럼프') || String(u.topic).includes('이재명')
                ? 'b-warn'
                : 'b-blue';
        const pts = (u.key_points || []).map((kp) => `<li>${esc(kp)}</li>`).join('');
        return `<article class="m-card">
          <div class="m-badge-row">
            <span class="m-badge ${bCls}">${esc(u.topic)}</span>
            ${u.source_type ? `<span class="m-badge b-muted">${esc(u.source_type)}</span>` : ''}
          </div>
          <h3 class="m-headline" style="font-size:15.5px;">${esc(u.title)}</h3>
          <p class="m-body-text">${esc(u.summary)}</p>
          ${pts ? `<ul class="m-bullets">${pts}</ul>` : ''}
          ${u.impact ? `<div class="m-callout co-entry"><strong>시사점</strong> ${esc(u.impact)}</div>` : ''}
          ${renderLinks(u.source_url, u.source_label || '원문 보기', u.extra_links)}
        </article>`;
      })
      .join('');

    // Footer Prev/Next Navigation
    const dates = [...(indexData?.dates || [])].sort((a, b) => String(b).localeCompare(String(a)));
    const curIdx = dates.indexOf(briefing.briefing_date);
    const newerDate = curIdx > 0 ? dates[curIdx - 1] : null;
    const olderDate = curIdx >= 0 && curIdx < dates.length - 1 ? dates[curIdx + 1] : null;

    app.innerHTML = `
      <section id="sec-macro" class="m-section">
        <div class="m-stat-grid">${statsHtml}</div>
        <div class="m-macro-box">
          <h1 class="m-headline">${esc(briefing.macro_pulse?.headline || '오늘의 글로벌 시장 판세')}</h1>
          <p class="m-body-text">${esc(briefing.macro_pulse?.summary || '')}</p>
          ${macroBullets ? `<ul class="m-bullets">${macroBullets}</ul>` : ''}
          ${macroSources ? `<div class="m-link-row">${macroSources}</div>` : ''}
        </div>
      </section>

      <section id="sec-etf" class="m-section">
        <div class="m-card">
          <div class="m-card-head">
            <h2 class="m-sec-title">주요 ETF vs 벤치마크 추이 (1M)</h2>
            ${primaryEtf ? `<span class="m-badge ${sigCls}">${esc(primaryEtf.name)} · ${esc(primaryEtf.signal_state)}</span>` : ''}
          </div>
          ${etfCompareSvg(compareRows, theme)}
          <div class="m-legend-list">${legendRowsHtml}</div>
          ${
            primaryEtf
              ? `<div class="m-callout co-entry">
                  <div>${esc(primaryEtf.summary)}</div>
                  ${
                    (primaryEtf.key_points || []).length > 0
                      ? `<ul class="m-bullets" style="margin-top:6px;">${primaryEtf.key_points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`
                      : ''
                  }
                </div>`
              : ''
          }
        </div>

        <div class="m-card">
          <div class="m-card-head">
            <h2 class="m-sec-title">투자 방향별 상대 강도</h2>
            <span class="m-sub">성장 · 안정 분산 후보</span>
          </div>
          <div class="m-bar-list">${dirsHtml}</div>
        </div>
      </section>

      ${
        dipSectors.length > 0
          ? `<section id="sec-dip" class="m-section">
              <div class="m-band-head band-dip">
                <span>저점매수 · 분할적립 유망 분야</span>
                <span class="num">${dipSectors.length}개 분야</span>
              </div>
              ${outlook.as_of_note ? `<div class="m-sub num">${esc(outlook.as_of_note)}</div>` : ''}
              ${outlook.methodology_note ? `<div class="m-sub">${esc(outlook.methodology_note)}</div>` : ''}
              ${dipSectors.map((s) => renderSectorCard(s, 'dip_buy')).join('')}
            </section>`
          : ''
      }

      ${
        promSectors.length > 0 || avoidSectors.length > 0
          ? `<section id="sec-sectors" class="m-section">
              ${
                promSectors.length > 0
                  ? `<div class="m-band-head band-promising">
                      <span>상승 추세 · 강세 지속 분야</span>
                      <span class="num">${promSectors.length}개 분야</span>
                    </div>
                    ${promSectors.map((s) => renderSectorCard(s, 'promising')).join('')}`
                  : ''
              }
              ${
                avoidSectors.length > 0
                  ? `<div class="m-band-head band-avoid" style="margin-top:6px;">
                      <span>약세 · 칼날 잡기 경계 (저점매수 보류)</span>
                      <span class="num">${avoidSectors.length}개 분야</span>
                    </div>
                    ${avoidSectors.map((s) => renderSectorCard(s, 'avoid')).join('')}`
                  : ''
              }
            </section>`
          : ''
      }

      ${
        alerts.length > 0 || tracks.length > 0
          ? `<section id="sec-alerts" class="m-section">
              ${
                alerts.length > 0
                  ? `<div class="m-card-head">
                      <h2 class="m-sec-title">부동산 · 금리 주요 동향</h2>
                      <span class="m-sub num">${alerts.length}건 업데이트</span>
                    </div>
                    ${alertsHtml}`
                  : ''
              }
              ${
                tracks.length > 0
                  ? `<div class="m-card">
                      <div class="m-card-head">
                        <h2 class="m-sec-title">최근 14일 시장 흐름</h2>
                        <span class="m-sub">우호 · 중립 · 역풍</span>
                      </div>
                      <div class="m-tl-list">${timelineHtml}</div>
                    </div>`
                  : ''
              }
            </section>`
          : ''
      }

      ${
        interests.length > 0
          ? `<section id="sec-interests" class="m-section">
              <div class="m-card-head">
                <h2 class="m-sec-title">관심사 엄선 브리핑</h2>
                <span class="m-sub num">신규 핵심 ${interests.length}건</span>
              </div>
              ${interestsHtml}
            </section>`
          : ''
      }

      <nav class="m-footer-nav" aria-label="날짜 이동">
        <a class="m-nav-btn ${olderDate ? '' : 'disabled'}" href="${olderDate ? `../${esc(olderDate)}/` : '#'}">← ${olderDate ? esc(olderDate.slice(5)) : '이전 없음'}</a>
        <a class="m-nav-btn" href="../">날짜 목록</a>
        <a class="m-nav-btn ${newerDate ? '' : 'disabled'}" href="${newerDate ? `../${esc(newerDate)}/` : '#'}">${newerDate ? `${esc(newerDate.slice(5))} →` : '최신입니다'}</a>
      </nav>
      <a class="m-nav-btn" href="#top" style="margin-top:4px;">맨 위로 ↑</a>
    `;
  }

  let cachedBriefing = null;
  let cachedIndex = null;

  async function boot() {
    initTheme();

    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = getTheme() === 'dark' ? 'light' : 'dark';
        setTheme(next);
        if (cachedBriefing && pageMode === 'briefing') {
          renderBriefingContent(cachedBriefing, cachedIndex);
        }
      });
    }

    try {
      cachedIndex = await fetchJson('data/index.json');
      if (pageMode === 'briefing') {
        cachedBriefing = await fetchJson(`data/${targetDate}.json`);
        renderBriefingContent(cachedBriefing, cachedIndex);
      } else {
        renderIndexContent(cachedIndex);
      }
    } catch (err) {
      const app = document.getElementById('app');
      app.innerHTML = `<div class="m-card"><div class="m-error">${esc(err.message)}</div></div>`;
    }
  }

  boot();
})();
