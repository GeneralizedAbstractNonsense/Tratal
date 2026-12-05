const RouteStore = (() => {
    const storageKey = 'tratal.routes.v1';
    const stepTypes = new Set(['atac', 'cotral', 'trenitalia']);

    function isHttpUrl(value) {
        if (typeof value !== 'string') return false;
        try {
            const url = new URL(value);
            return url.protocol === 'http:' || url.protocol === 'https:';
        } catch {
            return false;
        }
    }

    function validate(routes) {
        if (!Array.isArray(routes) || routes.length === 0) {
            throw new Error('The JSON file must contain an array with at least one route.');
        }

        const ids = new Set();
        routes.forEach((route, routeIndex) => {
            if (!route || typeof route !== 'object' ||
                typeof route.id !== 'string' || !/^[\w-]+$/.test(route.id) ||
                typeof route.title !== 'string' || !route.title.trim()) {
                throw new Error(`Route ${routeIndex + 1} must have a valid id and title.`);
            }
            if (ids.has(route.id)) throw new Error(`Duplicate route ID: ${route.id}.`);
            ids.add(route.id);
            if (route.link !== undefined && !isHttpUrl(route.link)) {
                throw new Error(`The link for "${route.title}" must start with http:// or https://.`);
            }
            if (!Array.isArray(route.options) || route.options.length === 0) {
                throw new Error(`Route "${route.title}" must contain at least one option.`);
            }

            route.options.forEach((option, optionIndex) => {
                if (!option || !Array.isArray(option.steps) || option.steps.length === 0) {
                    throw new Error(`Option ${optionIndex + 1} of "${route.title}" must contain at least one step.`);
                }
                if (option.optTag !== undefined && typeof option.optTag !== 'string') {
                    throw new Error(`optTag for option ${optionIndex + 1} must be a string.`);
                }
                if (option.optTitle !== undefined && typeof option.optTitle !== 'string') {
                    throw new Error(`optTitle for option ${optionIndex + 1} must be a string.`);
                }
                option.steps.forEach((step, stepIndex) => {
                    if (!step || typeof step !== 'object' ||
                        typeof step.stepNumber !== 'number' ||
                        typeof step.operator !== 'string' ||
                        typeof step.badge !== 'string' ||
                        typeof step.subtitle !== 'string' ||
                        !stepTypes.has(step.type)) {
                        throw new Error(`Step ${stepIndex + 1} in option ${optionIndex + 1} of "${route.title}" is invalid.`);
                    }
                    if (step.time !== undefined && typeof step.time !== 'string') {
                        throw new Error(`The time field for step ${stepIndex + 1} must be a string.`);
                    }
                    if (step.type === 'atac' && (typeof step.atacLines !== 'string' || !step.atacLines.trim())) {
                        throw new Error(`ATAC step ${stepIndex + 1} must specify atacLines.`);
                    }
                    if (step.type === 'cotral' && !isHttpUrl(step.cotralUrl)) {
                        throw new Error(`Cotral step ${stepIndex + 1} must specify an HTTP(S) cotralUrl.`);
                    }
                    if (step.type === 'trenitalia' && (typeof step.station !== 'string' || !step.station.trim())) {
                        throw new Error(`Trenitalia step ${stepIndex + 1} must specify a station.`);
                    }
                    if (step.rfiUrl !== undefined && !isHttpUrl(step.rfiUrl)) {
                        throw new Error(`The rfiUrl for step ${stepIndex + 1} must start with http:// or https://.`);
                    }
                });
            });
        });

        return routes;
    }

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[character]);
    }

    async function load() {
        const savedRoutes = localStorage.getItem(storageKey);
        if (savedRoutes !== null) {
            try {
                return validate(JSON.parse(savedRoutes));
            } catch (error) {
                throw new Error(`The saved custom routes are invalid: ${error.message}`);
            }
        }

        const response = await fetch('routes.json');
        if (!response.ok) throw new Error(`Could not load routes.json (${response.status}).`);
        return validate(await response.json());
    }

    function save(routes) {
        const validatedRoutes = validate(routes);
        localStorage.setItem(storageKey, JSON.stringify(validatedRoutes));
    }

    function reset() {
        localStorage.removeItem(storageKey);
    }

    return { load, save, reset, validate, escapeHTML };
})();
