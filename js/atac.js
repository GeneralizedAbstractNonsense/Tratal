// js/atac.js
function escapeATACHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

const ATAC = {
    async fetchTimetable(pathCode, daysFromNow = 0) {
        const endpoint = `https://viaggiacon.atac.roma.it/proxy/proxy.ashx?url=url.tpPortalPathTimetable/pathCode=${encodeURIComponent(pathCode)}&daysFromNow=${encodeURIComponent(daysFromNow)}`;
        const response = await fetch(endpoint);
        if (!response.ok) throw new Error('Errore di rete ATAC');
        const data = await response.json();
        if (data.status === 'ok' && Array.isArray(data.timinglist)) {
            return data.timinglist;
        }
        throw new Error(`Nessun orario trovato per la linea ${pathCode}`);
    },

    renderTable(container, timinglist, pathCode, days) {
        const sorted = [...timinglist].sort((a, b) => {
            const hA = parseInt(a.time, 10);
            const hB = parseInt(b.time, 10);
            return (hA < 4 ? hA + 24 : hA) - (hB < 4 ? hB + 24 : hB);
        });

        let html = `
            <table class="atac-table">
                <thead>
                    <tr>
                        <th>Ora</th>
                        <th>Minuti di passaggio (${escapeATACHTML(pathCode)} — Giorno +${escapeATACHTML(days)})</th>
                    </tr>
                </thead>
                <tbody>`;

        sorted.forEach(item => {
            const hour = String(item.time ?? '').padStart(2, '0');
            const minutes = item.minute ? String(item.minute).split(' ').join(', ') : '-';
            html += `<tr><td class="hour-cell">${escapeATACHTML(hour)}</td><td class="minutes-cell">${escapeATACHTML(minutes)}</td></tr>`;
        });

        html += `</tbody></table>`;
        container.innerHTML = html;
    },

    initWidgets() {
        document.querySelectorAll('[data-atac-lines]').forEach(widget => {
            const lines = widget.dataset.atacLines.split(',').map(s => s.trim());
            if (!lines.length) return;

            const initialLine = lines[0];

            const buttonsHtml = lines.map((line, idx) => 
                `<button type="button" class="line-btn ${idx === 0 ? 'active' : ''}" data-line="${escapeATACHTML(line)}">${escapeATACHTML(line)}</button>`
            ).join('');

            widget.innerHTML = `
                <div class="timetable-controls">
                    <div class="lines-list">${buttonsHtml}</div>
                    <div class="control-inputs">
                        <div class="input-item">
                            <label>Codice Tratta:</label>
                            <input type="text" class="atac-path-input" value="${escapeATACHTML(initialLine)}">
                        </div>
                        <div class="input-item">
                            <label>Giorni da oggi:</label>
                            <input type="number" class="atac-days-input" value="0" min="0" max="7">
                        </div>
                        <button type="button" class="fetch-btn atac-fetch-btn">Carica Orari</button>
                    </div>
                </div>
                <div class="timetable-wrapper">
                    <div class="timetable-placeholder">Caricamento orari in corso...</div>
                </div>
            `;

            const wrapper = widget.querySelector('.timetable-wrapper');
            const pathInput = widget.querySelector('.atac-path-input');
            const daysInput = widget.querySelector('.atac-days-input');
            const fetchBtn = widget.querySelector('.atac-fetch-btn');

            const load = async () => {
                const line = pathInput.value.trim();
                const days = daysInput.value || '0';
                if (!line) return;

                wrapper.innerHTML = '<div class="timetable-placeholder">Caricamento in corso...</div>';
                try {
                    const data = await ATAC.fetchTimetable(line, days);
                    ATAC.renderTable(wrapper, data, line, days);
                } catch (err) {
                    const endpoint = `https://viaggiacon.atac.roma.it/proxy/proxy.ashx?url=url.tpPortalPathTimetable/pathCode=${encodeURIComponent(line)}&daysFromNow=${encodeURIComponent(days)}`;
                    wrapper.innerHTML = `
                        <div class="timetable-placeholder">
                            Impossibile caricare direttamente (blocco CORS browser).<br>
                            <a href="${escapeATACHTML(endpoint)}" target="_blank" rel="noopener noreferrer" style="color:var(--primary); font-weight:600; margin-top:8px; display:inline-block;">Apri JSON Orari ATAC ➔</a>
                        </div>`;
                }
            };

            widget.querySelectorAll('.line-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    widget.querySelectorAll('.line-btn').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    pathInput.value = btn.dataset.line;
                    load();
                });
            });

            fetchBtn.addEventListener('click', load);
            daysInput.addEventListener('change', load);

            load();
        });
    }
};

document.addEventListener('DOMContentLoaded', () => ATAC.initWidgets());
