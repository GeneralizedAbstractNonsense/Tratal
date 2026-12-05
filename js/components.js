// js/components.js
function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

const TransportComponents = {
    initCotral() {
        document.querySelectorAll('[data-cotral-url]').forEach(el => {
            const url = el.dataset.cotralUrl;
            const label = el.dataset.label || 'Cotral';
            const safeLabel = escapeHTML(label);
            const safeUrl = escapeHTML(url);
            
            el.innerHTML = `
                <div style="margin-bottom: 12px; display:flex; justify-content:flex-end;">
                    <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="direct-btn">
                        <span>${safeLabel}</span>
                        <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                    </a>
                </div>
                <div class="iframe-container">
                    <iframe src="${safeUrl}"
                            title="${safeLabel}"
                            loading="lazy" 
                            style="background-color: #000000; opacity: 0; transition: opacity 0.4s ease;" 
                            onload="this.style.opacity='1'">
                    </iframe>
                </div>
            `;
        });
    },

    initTrenitalia() {
        document.querySelectorAll('[data-treni-station]').forEach(widget => {
            const stationId = widget.dataset.treniStation;
            const filter = widget.dataset.treniFilter
                ? widget.dataset.treniFilter.split(',').map(destination => destination.trim()).filter(Boolean)
                : [];
            const rfiUrl = widget.dataset.rfiUrl || '';

            widget.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:8px; flex-wrap:wrap;">
                    <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                        <button type="button" class="direct-btn btn-refresh-trains">Reload</button>
                        ${rfiUrl ? `
                            <a href="${rfiUrl}" target="_blank" rel="noopener noreferrer" class="direct-btn">
                                <span>RFI Monitor</span>
                                <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                            </a>
                        ` : ''}
                    </div>
                    <span class="update-label train-last-update" style="font-size:0.8rem; color:var(--text-muted)">Ultimo agg: --:--</span>
                </div>
                <div class="train-list-container">
                    <div class="timetable-placeholder">Caricamento treni in corso...</div>
                </div>
            `;

            const container = widget.querySelector('.train-list-container');
            const updateLabel = widget.querySelector('.train-last-update');
            const refreshBtn = widget.querySelector('.btn-refresh-trains');

            const load = async () => {
                container.innerHTML = '<div class="timetable-placeholder">Caricamento partenze...</div>';
                refreshBtn.disabled = true;
                try {
                    const targetUrl = `https://www.viaggiatreno.it/infomobilita/resteasy/viaggiatreno/partenze/${encodeURIComponent(stationId)}/${Date.now()}`;
                    const proxyUrls = [
                        `https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`,
                        `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`
                    ];
                    let trains;
                    let lastError;

                    for (const proxyUrl of proxyUrls) {
                        try {
                            const response = await fetch(proxyUrl, { cache: 'no-store' });
                            if (!response.ok) throw new Error(`Proxy HTTP ${response.status}`);
                            const data = await response.json();
                            if (!Array.isArray(data)) throw new Error('Risposta Trenitalia non valida');
                            trains = data;
                            break;
                        } catch (error) {
                            lastError = error;
                        }
                    }
                    if (!trains) {
                        throw new Error(`Nessun proxy ha restituito le partenze${lastError ? `: ${lastError.message}` : '.'}`);
                    }

                    const filtered = filter.length > 0 
                        ? trains.filter(t => t && filter.some(d => (t.destinazione || '').toUpperCase().includes(d.toUpperCase())))
                        : trains.filter(Boolean);
                    filtered.sort((a, b) => {
                        const minutes = value => {
                            const match = /^(\d{1,2}):(\d{2})/.exec(String(value || ''));
                            return match ? Number(match[1]) * 60 + Number(match[2]) : Number.MAX_SAFE_INTEGER;
                        };
                        return minutes(a.compOrarioPartenza) - minutes(b.compOrarioPartenza);
                    });

                    const now = new Date();
                    updateLabel.innerText = `Ultimo agg: ${now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;

                    if (!filtered || filtered.length === 0) {
                        container.innerHTML = '<div class="timetable-placeholder">Nessun treno in partenza al momento.</div>';
                        return;
                    }

                    let html = '<div class="train-list">';
                    filtered.slice(0, 8).forEach(t => {
                        const delay = Number(t.ritardo) || 0;
                        const statusClass = delay > 0 ? 'delay' : 'ontime';
                        const statusText = delay > 0 ? `+${delay} min` : 'In orario';
                        const track = t.binarioEffettivoPartenzaDescrizione || t.binarioProgrammatoPartenzaDescrizione || '--';

                        html += `
                            <div class="train-item">
                                <div><span class="train-time">${escapeHTML(t.compOrarioPartenza || '--:--')}</span></div>
                                <div style="flex:1; margin:0 12px;">
                                    <div class="train-dest">${escapeHTML(t.destinazione || 'Destinazione non disponibile')}</div>
                                    <div class="train-meta">${escapeHTML(t.compTipologiaTreno || 'REG')} ${escapeHTML(t.numeroTreno || '')} • Binario ${escapeHTML(track)}</div>
                                </div>
                                <span class="status-badge ${statusClass}">${escapeHTML(statusText)}</span>
                            </div>`;
                    });
                    html += '</div>';
                    container.innerHTML = html;
                } catch (err) {
                    console.error('Caricamento partenze Trenitalia non riuscito:', err);
                    container.innerHTML = `
                        <div class="timetable-placeholder">
                            Impossibile caricare le partenze live. Riprova o apri il monitor RFI.
                        </div>`;
                } finally {
                    refreshBtn.disabled = false;
                }
            };

            refreshBtn.addEventListener('click', load);
            load();
        });
    }
};

document.addEventListener('DOMContentLoaded', () => {
    TransportComponents.initCotral();
    TransportComponents.initTrenitalia();

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    }
});
