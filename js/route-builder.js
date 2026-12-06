(() => {
    const list = document.getElementById('builder-list');
    const status = document.getElementById('builder-status');
    const preview = document.getElementById('json-preview');
    const importFile = document.getElementById('import-file');
    let routes = [];
    let weatherLocations = [];
    let hasUnsavedChanges = false;

    const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);

    const makeStep = () => ({
        stepNumber: 1,
        operator: '',
        badge: '',
        subtitle: '',
        type: 'atac',
        atacLines: ''
    });

    const makeOption = () => ({
        optTag: '',
        optTitle: 'Option 1',
        steps: [makeStep()]
    });

    const makeRoute = id => ({
        id,
        title: 'New route',
        options: [makeOption()]
    });

    const makeWeatherLocation = () => ({
        name: '',
        latitude: '',
        longitude: '',
        url: ''
    });

    function setStatus(message, state = 'ok') {
        status.textContent = message;
        status.dataset.state = state;
    }

    function getExportRoutes() {
        return routes.map(route => ({
            id: String(route.id || '').trim(),
            title: String(route.title || '').trim(),
            ...(String(route.link || '').trim() ? { link: route.link.trim() } : {}),
            options: (route.options || []).map(option => ({
                optTag: String(option.optTag || '').trim(),
                optTitle: String(option.optTitle || '').trim(),
                steps: (option.steps || []).map((step, index) => {
                    const result = {
                        stepNumber: index + 1,
                        operator: String(step.operator || '').trim(),
                        badge: String(step.badge || '').trim(),
                        subtitle: String(step.subtitle || '').trim(),
                        type: step.type
                    };
                    if (String(step.time || '').trim()) result.time = step.time.trim();

                    if (step.type === 'atac') {
                        result.atacLines = String(step.atacLines || '').trim();
                    } else if (step.type === 'cotral') {
                        result.cotralUrl = String(step.cotralUrl || '').trim();
                        if (String(step.label || '').trim()) result.label = step.label.trim();
                    } else if (step.type === 'trenitalia') {
                        result.station = String(step.station || '').trim();
                        if (String(step.filter || '').trim()) result.filter = step.filter.trim();
                        if (String(step.rfiUrl || '').trim()) result.rfiUrl = step.rfiUrl.trim();
                    }
                    return result;
                })
            }))
        }));
    }

    function getExportConfig() {
        return {
            weatherLocations: weatherLocations.map(location => ({
                name: String(location.name || '').trim(),
                latitude: String(location.latitude ?? '').trim() ? Number(location.latitude) : NaN,
                longitude: String(location.longitude ?? '').trim() ? Number(location.longitude) : NaN,
                ...(String(location.url || '').trim() ? { url: location.url.trim() } : {})
            })),
            routes: getExportRoutes()
        };
    }

    function renderPreview() {
        preview.textContent = JSON.stringify(getExportConfig(), null, 2);
    }

    function field(label, value, attributes = '', wide = false, placeholder = '') {
        return `
            <label class="builder-field ${wide ? 'wide' : ''}">
                <span>${escapeHTML(label)}</span>
                <input ${attributes} value="${escapeHTML(value)}" placeholder="${escapeHTML(placeholder)}">
            </label>`;
    }

    function routeMarkup(route, routeIndex) {
        const options = route.options || [];
        return `
            <article class="route-card">
                <div class="route-card-header">
                    <div>
                        <h2>Route ${routeIndex + 1}</h2>
                        <p class="section-caption">A route can contain several travel options.</p>
                    </div>
                    <button class="icon-button danger" type="button" data-action="remove-route" data-route="${routeIndex}" aria-label="Remove route ${routeIndex + 1}" ${routes.length === 1 ? 'disabled' : ''}>✕</button>
                </div>
                <div class="field-grid">
                    ${field('Route ID (letters, numbers, hyphens)', route.id, `data-route="${routeIndex}" data-field="id"`, false, 'home-to-work')}
                    ${field('Route title', route.title, `data-route="${routeIndex}" data-field="title"`, false, 'Home → Work')}
                    ${field('Optional route link', route.link, `type="url" data-route="${routeIndex}" data-field="link"`, true, 'https://…')}
                </div>
                <div class="options-list">
                    ${options.map((option, optionIndex) => optionMarkup(option, routeIndex, optionIndex)).join('')}
                </div>
                <div class="option-actions">
                    <button class="button button-secondary button-small" type="button" data-action="add-option" data-route="${routeIndex}">＋ Add travel option</button>
                </div>
            </article>`;
    }

    function weatherMarkup() {
        return `
            <section class="weather-config-card" aria-labelledby="weather-config-title">
                <div class="route-card-header">
                    <div>
                        <h2 id="weather-config-title">Weather locations</h2>
                        <p class="section-caption">Choose the places shown in the weather widgets.</p>
                    </div>
                </div>
                <div class="weather-locations-list">
                    ${weatherLocations.map((location, index) => `
                        <div class="weather-location">
                            <div class="weather-location-header">
                                <strong>Location ${index + 1}</strong>
                                <button class="icon-button danger" type="button" data-action="remove-weather-location" data-weather="${index}" aria-label="Remove weather location ${index + 1}">✕</button>
                            </div>
                            <div class="field-grid">
                                ${field('Location name', location.name, `data-weather="${index}" data-field="name"`, false, 'Guidonia')}
                                ${field('Latitude', location.latitude, `type="number" step="any" min="-90" max="90" data-weather="${index}" data-field="latitude"`, false, '41.9961')}
                                ${field('Longitude', location.longitude, `type="number" step="any" min="-180" max="180" data-weather="${index}" data-field="longitude"`, false, '12.7214')}
                                ${field('Optional forecast link', location.url, `type="url" data-weather="${index}" data-field="url"`, true, 'https://…')}
                            </div>
                        </div>
                    `).join('')}
                </div>
                <div class="option-actions">
                    <button class="button button-secondary button-small" type="button" data-action="add-weather-location">＋ Add weather location</button>
                </div>
            </section>`;
    }

    function optionMarkup(option, routeIndex, optionIndex) {
        const steps = option.steps || [];
        return `
            <section class="option-card" aria-label="Travel option ${optionIndex + 1}">
                <div class="option-header">
                    <div class="option-heading">
                        <span class="option-index">Option ${optionIndex + 1}</span>
                        <h3 class="option-title">${escapeHTML(option.optTitle || 'Untitled option')}</h3>
                    </div>
                    <button class="icon-button danger" type="button" data-action="remove-option" data-route="${routeIndex}" data-option="${optionIndex}" aria-label="Remove option ${optionIndex + 1}" ${optionCount(routeIndex) === 1 ? 'disabled' : ''}>✕</button>
                </div>
                <div class="field-grid">
                    ${field('Small label (optional)', option.optTag, `data-route="${routeIndex}" data-option="${optionIndex}" data-field="optTag"`, false, 'Fastest')}
                    ${field('Option name', option.optTitle, `data-route="${routeIndex}" data-option="${optionIndex}" data-field="optTitle"`, false, 'Bus → Train')}
                </div>
                <div class="steps-list">
                    ${steps.map((step, stepIndex) => stepMarkup(step, routeIndex, optionIndex, stepIndex)).join('')}
                </div>
                <div class="option-actions">
                    <button class="button button-secondary button-small" type="button" data-action="add-step" data-route="${routeIndex}" data-option="${optionIndex}">＋ Add step</button>
                </div>
            </section>`;
    }

    function optionCount(routeIndex) {
        return (routes[routeIndex]?.options || []).length;
    }

    function stepMarkup(step, routeIndex, optionIndex, stepIndex) {
        const prefix = `data-route="${routeIndex}" data-option="${optionIndex}" data-step="${stepIndex}"`;
        const typeOptions = [
            ['atac', 'ATAC bus / metro / tram'],
            ['cotral', 'Cotral bus'],
            ['trenitalia', 'Trenitalia train']
        ];
        let serviceFields = '';
        if (step.type === 'atac') {
            serviceFields = field('ATAC line codes', step.atacLines, `${prefix} data-field="atacLines"`, true, '163R, METROBA');
        } else if (step.type === 'cotral') {
            serviceFields = `
                ${field('Cotral timetable URL', step.cotralUrl, `type="url" ${prefix} data-field="cotralUrl"`, true, 'https://cotralspa.it/…')}
                ${field('Button label (optional)', step.label, `${prefix} data-field="label"`, true, 'Cotral timetable')}`;
        } else {
            serviceFields = `
                ${field('Station code', step.station, `${prefix} data-field="station"`, false, 'S08409')}
                ${field('Destination filter (comma-separated)', step.filter, `${prefix} data-field="filter"`, false, 'GUIDONIA, TIVOLI')}
                ${field('RFI board link (optional)', step.rfiUrl, `type="url" ${prefix} data-field="rfiUrl"`, true, 'https://iechub.rfi.it/…')}`;
        }

        return `
            <section class="step-card" aria-label="Step ${stepIndex + 1}">
                <div class="step-header">
                    <span class="step-name"><span class="step-number">${stepIndex + 1}</span> Travel step</span>
                    <div class="step-actions">
                        <button class="icon-button" type="button" data-action="move-step" data-direction="-1" data-route="${routeIndex}" data-option="${optionIndex}" data-step="${stepIndex}" aria-label="Move step up" ${stepIndex === 0 ? 'disabled' : ''}>↑</button>
                        <button class="icon-button" type="button" data-action="move-step" data-direction="1" data-route="${routeIndex}" data-option="${optionIndex}" data-step="${stepIndex}" aria-label="Move step down" ${stepIndex === stepCount(routeIndex, optionIndex) - 1 ? 'disabled' : ''}>↓</button>
                        <button class="icon-button danger" type="button" data-action="remove-step" data-route="${routeIndex}" data-option="${optionIndex}" data-step="${stepIndex}" aria-label="Remove step ${stepIndex + 1}" ${stepCount(routeIndex, optionIndex) === 1 ? 'disabled' : ''}>✕</button>
                    </div>
                </div>
                <div class="step-fields">
                    <label class="builder-field">
                        <span>Transport type</span>
                        <select ${prefix} data-field="type">
                            ${typeOptions.map(([value, label]) => `<option value="${value}" ${step.type === value ? 'selected' : ''}>${label}</option>`).join('')}
                        </select>
                    </label>
                    ${field('Operator', step.operator, `${prefix} data-field="operator"`, false, 'Trenitalia')}
                    ${field('Badge', step.badge, `${prefix} data-field="badge"`, false, 'Train FL2')}
                    ${field('Journey description', step.subtitle, `${prefix} data-field="subtitle"`, false, 'Tiburtina → Guidonia')}
                    ${field('Extra time (optional)', step.time, `${prefix} data-field="time"`, false, '+15 min')}
                    ${serviceFields}
                </div>
            </section>`;
    }

    function stepCount(routeIndex, optionIndex) {
        return (routes[routeIndex]?.options[optionIndex]?.steps || []).length;
    }

    function render() {
        list.innerHTML = routes.length
            ? `${weatherMarkup()}${routes.map(routeMarkup).join('')}`
            : '<p class="empty-state">No routes yet. Add a route to get started, or import a routes JSON file.</p>';
        if (!routes.length) list.insertAdjacentHTML('afterbegin', weatherMarkup());
        renderPreview();
    }

    function fieldOwner(target) {
        const route = Number(target.dataset.route);
        if (!Number.isInteger(route) || !routes[route]) return null;
        if (target.dataset.step !== undefined) {
            const option = Number(target.dataset.option);
            const step = Number(target.dataset.step);
            return routes[route].options?.[option]?.steps?.[step] || null;
        }
        if (target.dataset.option !== undefined) {
            return routes[route].options?.[Number(target.dataset.option)] || null;
        }
        return routes[route];
    }

    list.addEventListener('input', event => {
        const target = event.target;
        if (!target.matches('[data-field]') || target.dataset.field === 'type') return;
        const owner = target.dataset.weather !== undefined
            ? weatherLocations[Number(target.dataset.weather)]
            : fieldOwner(target);
        if (!owner) return;
        owner[target.dataset.field] = target.value;
        hasUnsavedChanges = true;
        renderPreview();
    });

    list.addEventListener('change', event => {
        const target = event.target;
        if (!target.matches('select[data-field="type"]')) return;
        const owner = fieldOwner(target);
        if (!owner) return;
        owner.type = target.value;
        if (target.value === 'atac' && !owner.atacLines) owner.atacLines = '';
        hasUnsavedChanges = true;
        render();
    });

    list.addEventListener('click', event => {
        const button = event.target.closest('[data-action]');
        if (!button || button.disabled) return;
        const routeIndex = Number(button.dataset.route);
        const route = routes[routeIndex];
        const optionIndex = Number(button.dataset.option);
        const option = route?.options?.[optionIndex];
        const stepIndex = Number(button.dataset.step);

        switch (button.dataset.action) {
            case 'add-weather-location':
                weatherLocations.push(makeWeatherLocation());
                break;
            case 'remove-weather-location':
                weatherLocations.splice(Number(button.dataset.weather), 1);
                break;
            case 'remove-route':
                routes.splice(routeIndex, 1);
                break;
            case 'add-option':
                route.options.push(makeOption());
                route.options[route.options.length - 1].optTitle = `Option ${route.options.length}`;
                break;
            case 'remove-option':
                route.options.splice(optionIndex, 1);
                break;
            case 'add-step':
                option.steps.push(makeStep());
                break;
            case 'remove-step':
                option.steps.splice(stepIndex, 1);
                break;
            case 'move-step': {
                const nextIndex = stepIndex + Number(button.dataset.direction);
                if (nextIndex >= 0 && nextIndex < option.steps.length) {
                    [option.steps[stepIndex], option.steps[nextIndex]] = [option.steps[nextIndex], option.steps[stepIndex]];
                }
                break;
            }
            default:
                return;
        }
        hasUnsavedChanges = true;
        render();
        setStatus('Changes are ready to export.');
    });

    document.getElementById('add-route').addEventListener('click', () => {
        const base = 'new-route';
        let id = base;
        let suffix = 2;
        while (routes.some(route => route.id === id)) id = `${base}-${suffix++}`;
        routes.push(makeRoute(id));
        hasUnsavedChanges = true;
        render();
        setStatus('Route added. Fill in its title and travel steps.');
        list.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    document.getElementById('new-set-button').addEventListener('click', () => {
        if (hasUnsavedChanges && !window.confirm('Start a new route file? Your unexported edits will be discarded.')) return;
        routes = [makeRoute('new-route')];
        hasUnsavedChanges = true;
        render();
        setStatus('Started a new route file. Add the route details and export when ready.');
        list.firstElementChild?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    document.getElementById('import-button').addEventListener('click', () => importFile.click());
    importFile.addEventListener('change', async () => {
        const file = importFile.files?.[0];
        if (!file) return;
        try {
            if (hasUnsavedChanges && !window.confirm('Import this file and replace your unexported edits?')) return;
            const imported = JSON.parse(await file.text());
            const config = RouteStore.validateConfig(imported);
            routes = config.routes;
            weatherLocations = config.weatherLocations;
            hasUnsavedChanges = true;
            render();
            setStatus(`Imported ${routes.length} route${routes.length === 1 ? '' : 's'} and ${weatherLocations.length} weather location${weatherLocations.length === 1 ? '' : 's'} from ${file.name}.`);
        } catch (error) {
            setStatus(`Import failed: ${error.message}`, 'error');
        } finally {
            importFile.value = '';
        }
    });

    document.getElementById('export-button').addEventListener('click', () => {
        try {
            const exported = RouteStore.validateConfig(getExportConfig());
            const blob = new Blob([`${JSON.stringify(exported, null, 2)}\n`], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'routes.json';
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            hasUnsavedChanges = false;
            setStatus('routes.json downloaded with routes and weather locations.');
        } catch (error) {
            setStatus(`Cannot export yet: ${error.message}`, 'error');
        }
    });

    async function init() {
        try {
            const config = await RouteStore.loadConfig();
            routes = config.routes;
            weatherLocations = config.weatherLocations;
            setStatus(`Loaded ${routes.length} route${routes.length === 1 ? '' : 's'} and ${weatherLocations.length} weather location${weatherLocations.length === 1 ? '' : 's'}. Your edits are not saved until you export.`);
        } catch (error) {
            routes = [];
            setStatus(`Could not load default routes: ${error.message} You can still import a file or add a route.`, 'error');
        }
        render();
    }

    init();
})();
