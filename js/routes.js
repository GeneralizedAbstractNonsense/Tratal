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
            throw new Error('Il JSON deve contenere un array con almeno una rotta.');
        }

        const ids = new Set();
        routes.forEach((route, routeIndex) => {
            if (!route || typeof route !== 'object' ||
                typeof route.id !== 'string' || !/^[\w-]+$/.test(route.id) ||
                typeof route.title !== 'string' || !route.title.trim()) {
                throw new Error(`La rotta ${routeIndex + 1} deve avere id e title validi.`);
            }
            if (ids.has(route.id)) throw new Error(`ID rotta duplicato: ${route.id}.`);
            ids.add(route.id);
            if (route.link !== undefined && !isHttpUrl(route.link)) {
                throw new Error(`Il link della rotta "${route.title}" deve iniziare con http:// o https://.`);
            }
            if (!Array.isArray(route.options) || route.options.length === 0) {
                throw new Error(`La rotta "${route.title}" deve contenere almeno un'opzione.`);
            }

            route.options.forEach((option, optionIndex) => {
                if (!option || !Array.isArray(option.steps) || option.steps.length === 0) {
                    throw new Error(`L'opzione ${optionIndex + 1} di "${route.title}" deve contenere almeno uno step.`);
                }
                if (option.optTag !== undefined && typeof option.optTag !== 'string') {
                    throw new Error(`Il campo optTag dell'opzione ${optionIndex + 1} deve essere una stringa.`);
                }
                if (option.optTitle !== undefined && typeof option.optTitle !== 'string') {
                    throw new Error(`Il campo optTitle dell'opzione ${optionIndex + 1} deve essere una stringa.`);
                }
                option.steps.forEach((step, stepIndex) => {
                    if (!step || typeof step !== 'object' ||
                        typeof step.stepNumber !== 'number' ||
                        typeof step.operator !== 'string' ||
                        typeof step.badge !== 'string' ||
                        typeof step.subtitle !== 'string' ||
                        !stepTypes.has(step.type)) {
                        throw new Error(`Lo step ${stepIndex + 1} dell'opzione ${optionIndex + 1} di "${route.title}" non è valido.`);
                    }
                    if (step.time !== undefined && typeof step.time !== 'string') {
                        throw new Error(`Il campo time dello step ${stepIndex + 1} deve essere una stringa.`);
                    }
                    if (step.type === 'atac' && (typeof step.atacLines !== 'string' || !step.atacLines.trim())) {
                        throw new Error(`Lo step ATAC ${stepIndex + 1} deve specificare atacLines.`);
                    }
                    if (step.type === 'cotral' && !isHttpUrl(step.cotralUrl)) {
                        throw new Error(`Lo step Cotral ${stepIndex + 1} deve specificare un cotralUrl http(s).`);
                    }
                    if (step.type === 'trenitalia' && (typeof step.station !== 'string' || !step.station.trim())) {
                        throw new Error(`Lo step Trenitalia ${stepIndex + 1} deve specificare station.`);
                    }
                    if (step.rfiUrl !== undefined && !isHttpUrl(step.rfiUrl)) {
                        throw new Error(`Il campo rfiUrl dello step ${stepIndex + 1} deve iniziare con http:// o https://.`);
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
                throw new Error(`Le rotte personalizzate salvate non sono valide: ${error.message}`);
            }
        }

        const response = await fetch('routes.json');
        if (!response.ok) throw new Error(`Caricamento routes.json non riuscito (${response.status}).`);
        return validate(await response.json());
    }

    function save(routes) {
        const validatedRoutes = validate(routes);
        localStorage.setItem(storageKey, JSON.stringify(validatedRoutes));
    }

    function reset() {
        localStorage.removeItem(storageKey);
    }

    return { load, save, reset, escapeHTML };
})();
