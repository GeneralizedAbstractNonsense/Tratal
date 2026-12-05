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

function formatViaggiaTrenoDate(date) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
        timeZone: 'Europe/Rome',
        weekday: 'short',
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(date).map(({ type, value }) => [type, value]));
    const monthNumber = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(parts.month) + 1;
    const utcFromRome = Date.UTC(
        Number(parts.year),
        monthNumber - 1,
        Number(parts.day),
        Number(parts.hour),
        Number(parts.minute),
        Number(parts.second)
    );
    const currentUtc = Math.floor(date.getTime() / 1000) * 1000;
    const offsetMinutes = Math.round((utcFromRome - currentUtc) / 60000);
    const offsetSign = offsetMinutes >= 0 ? '+' : '-';
    const absoluteOffset = Math.abs(offsetMinutes);
    const offset = `${offsetSign}${String(Math.floor(absoluteOffset / 60)).padStart(2, '0')}${String(absoluteOffset % 60).padStart(2, '0')}`;

    return `${parts.weekday} ${parts.month} ${parts.day} ${parts.year} ${parts.hour}:${parts.minute}:${parts.second} GMT${offset}`;
}

const trainDepartureRequests = new Map();

async function fetchTrainDepartures(stationId) {
    if (trainDepartureRequests.has(stationId)) {
        return trainDepartureRequests.get(stationId);
    }

    const request = (async () => {
        const requestDate = encodeURIComponent(formatViaggiaTrenoDate(new Date()));
        const targetUrl = `http://www.viaggiatreno.it/infomobilita/resteasy/viaggiatreno/partenze/${encodeURIComponent(stationId)}/${requestDate}`;
        const proxyUrls = [
            `https://api.cors.lol/?url=${encodeURIComponent(targetUrl)}`,
            `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`
        ];
        const controllers = [];
        try {
            return await Promise.any(proxyUrls.map(async proxyUrl => {
                const controller = new AbortController();
                controllers.push(controller);
                const timeout = setTimeout(() => controller.abort(), 6000);
                try {
                    const response = await fetch(proxyUrl, {
                        cache: 'no-store',
                        signal: controller.signal
                    });
                    if (!response.ok) throw new Error(`Proxy HTTP ${response.status}`);
                    const data = await response.json();
                    if (!Array.isArray(data)) throw new Error('Invalid ViaggiaTreno response');
                    return data;
                } finally {
                    clearTimeout(timeout);
                }
            }));
        } catch (error) {
            throw new Error(`Neither CORS proxy returned train departures within 6 seconds: ${error.message}`);
        } finally {
            controllers.forEach(controller => controller.abort());
        }
    })();

    trainDepartureRequests.set(stationId, request);
    try {
        return await request;
    } finally {
        if (trainDepartureRequests.get(stationId) === request) {
            trainDepartureRequests.delete(stationId);
        }
    }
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
                        <button type="button" class="direct-btn btn-refresh-trains">Refresh</button>
                        ${rfiUrl ? `
                            <a href="${rfiUrl}" target="_blank" rel="noopener noreferrer" class="direct-btn">
                                <span>RFI Monitor</span>
                                <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                            </a>
                        ` : ''}
                    </div>
                    <span class="update-label train-last-update" style="font-size:0.8rem; color:var(--text-muted)">Last updated: --:--</span>
                </div>
                ${filter.length ? `<p class="train-filter-label">Showing trains to: ${escapeHTML(filter.join(', '))}</p>` : ''}
                <div class="train-list-container">
                    <div class="timetable-placeholder">Loading departures...</div>
                </div>
            `;

            const container = widget.querySelector('.train-list-container');
            const updateLabel = widget.querySelector('.train-last-update');
            const refreshBtn = widget.querySelector('.btn-refresh-trains');

            const load = async () => {
                container.innerHTML = '<div class="timetable-placeholder">Loading departures...</div>';
                refreshBtn.disabled = true;
                try {
                    const trains = await fetchTrainDepartures(stationId);

                    const normalize = value => String(value ?? '')
                        .normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '')
                        .toUpperCase();
                    const filtered = filter.length > 0
                        ? trains.filter(train => train && filter.some(destination =>
                            normalize(train.destinazione).includes(normalize(destination))))
                        : trains.filter(Boolean);
                    filtered.sort((a, b) => {
                        const minutes = value => {
                            const match = /^(\d{1,2}):(\d{2})/.exec(String(value || ''));
                            return match ? Number(match[1]) * 60 + Number(match[2]) : Number.MAX_SAFE_INTEGER;
                        };
                        return minutes(a.compOrarioPartenza) - minutes(b.compOrarioPartenza);
                    });

                    const now = new Date();
                    updateLabel.innerText = `Last updated: ${now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;

                    if (!filtered || filtered.length === 0) {
                        container.innerHTML = '<div class="timetable-placeholder">No matching departures at this time.</div>';
                        return;
                    }

                    let html = '<div class="train-list">';
                    filtered.slice(0, 8).forEach(t => {
                        const delay = Number(t.ritardo) || 0;
                        const statusClass = delay > 0 ? 'delay' : 'ontime';
                        const statusText = delay > 0 ? `+${delay} min` : 'On time';
                        const track = t.binarioEffettivoPartenzaDescrizione || t.binarioProgrammatoPartenzaDescrizione || '--';

                        html += `
                            <div class="train-item">
                                <div><span class="train-time">${escapeHTML(t.compOrarioPartenza || '--:--')}</span></div>
                                <div style="flex:1; margin:0 12px;">
                                    <div class="train-dest">${escapeHTML(t.destinazione || 'Destinazione non disponibile')}</div>
                                    <div class="train-meta">${escapeHTML(t.compTipologiaTreno || 'REG')} ${escapeHTML(t.numeroTreno || '')} • Platform ${escapeHTML(track)}</div>
                                </div>
                                <span class="status-badge ${statusClass}">${escapeHTML(statusText)}</span>
                            </div>`;
                    });
                    html += '</div>';
                    container.innerHTML = html;
                } catch (err) {
                    console.error('Failed to load ViaggiaTreno departures:', err);
                    container.innerHTML = `
                        <div class="timetable-placeholder">
                            Could not load live departures. Try again or open the RFI monitor.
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
