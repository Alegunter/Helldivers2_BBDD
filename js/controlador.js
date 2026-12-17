/**
 * Controlador MVC: Coordina eventos de la UI, validaciones y llamadas al Modelo.
 */
const Controlador = (() => {
    let currentTab = 'dashboard';
    let currentEditId = null;
    let pendingDeleteId = null;
    let currentRows = [];
    let currentFkLookupMaps = {};

    async function init() {
        try {
            await DatabaseManager.init();
            Vista.setDbStatus('online', 'EN LÍNEA // INDEXEDDB');
            bindGlobalEvents();
            navigateTo('dashboard');
        } catch (err) {
            console.error(err);
            Vista.setDbStatus('error', 'ERROR DE CONEXIÓN');
            Vista.showAlert(`Error al inicializar la base de datos: ${err.message}`, 'error');
        }
    }

    function bindGlobalEvents() {
        // Menú lateral
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', () => navigateTo(btn.dataset.tab));
        });

        // Exportar archivo SQLite
        document.getElementById('btn-export-db').addEventListener('click', () => {
            try {
                DatabaseManager.exportFile();
                Vista.showAlert('Copia de seguridad .sqlite generada correctamente.');
            } catch (err) {
                Vista.showAlert(`Error al exportar: ${err.message}`, 'error');
            }
        });

        // Modales
        document.getElementById('btn-close-modal').addEventListener('click', Vista.closeFormModal);
        document.getElementById('btn-cancel-modal').addEventListener('click', Vista.closeFormModal);
        document.getElementById('record-form').addEventListener('submit', handleFormSubmit);

        document.getElementById('btn-close-confirm').addEventListener('click', Vista.closeConfirmModal);
        document.getElementById('btn-cancel-confirm').addEventListener('click', Vista.closeConfirmModal);
        document.getElementById('btn-accept-confirm').addEventListener('click', handleConfirmDelete);
    }

    async function navigateTo(tabName) {
        currentTab = tabName;
        Vista.setActiveNav(tabName);

        if (tabName === 'dashboard') {
            const stats = Modelo.getStats();
            const configs = {};
            Modelo.getAllTableNames().forEach(name => {
                configs[name] = Modelo.getTableConfig(name);
            });
            Vista.renderDashboard(stats, configs);

            document.querySelectorAll('.stat-card').forEach(card => {
                card.addEventListener('click', () => navigateTo(card.dataset.openTab));
            });
            return;
        }

        if (tabName === 'guerra_galactica') {
            document.getElementById('content-area').innerHTML = `
                <div class="loading-box">
                    <div class="spinner"></div>
                    <p>SINCRONIZANDO TELEMETRÍA CON LA SUPER TIERRA...</p>
                </div>
            `;
            const data = await Modelo.getGalacticWarData();
            if (currentTab !== 'guerra_galactica') return;
            Vista.renderGalacticWar(data);

            const btnRefresh = document.getElementById('btn-refresh-gw');
            if (btnRefresh) {
                btnRefresh.addEventListener('click', () => navigateTo('guerra_galactica'));
            }
            return;
        }
        
        renderCurrentTable('');
    }

    function buildFkData(config) {
        const fkOptionsMap = {};
        const fkLookupMaps = {};
        config.fields.forEach(f => {
            if (f.type === 'fk') {
                const options = Modelo.getForeignKeyOptions(f.refTable, f.refLabel);
                fkOptionsMap[f.name] = options;
                const lookup = {};
                options.forEach(o => { lookup[o.id] = o.label; });
                fkLookupMaps[f.name] = lookup;
            }
        });
        return { fkOptionsMap, fkLookupMaps };
    }

    function renderCurrentTable(searchTerm = '') {
        const config = Modelo.getTableConfig(currentTab);
        const { fkLookupMaps } = buildFkData(config);
        currentFkLookupMaps = fkLookupMaps;
        currentRows = Modelo.getAll(currentTab);

        const filtered = filterRows(currentRows, searchTerm);
        Vista.renderTableView(currentTab, config, filtered, fkLookupMaps, searchTerm);
        bindTableEvents();
    }

    function filterRows(rows, term) {
        const q = term.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter(row =>
            Object.values(row).some(val =>
                val !== null && val !== undefined && String(val).toLowerCase().includes(q)
            )
        );
    }

    function bindTableEvents() {
        const btnNew = document.getElementById('btn-new-record');
        if (btnNew) {
            btnNew.addEventListener('click', () => openCreateForm());
        }

        const searchInput = document.getElementById('search-input');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                const term = e.target.value;
                const config = Modelo.getTableConfig(currentTab);
                const filtered = filterRows(currentRows, term);
                Vista.renderTableView(currentTab, config, filtered, currentFkLookupMaps, term);
                bindTableEvents();
                const restored = document.getElementById('search-input');
                restored.focus();
                restored.setSelectionRange(term.length, term.length);
            });
        }

        document.querySelectorAll('[data-action="edit"]').forEach(btn => {
            btn.addEventListener('click', () => openEditForm(Number(btn.dataset.id)));
        });

        document.querySelectorAll('[data-action="delete"]').forEach(btn => {
            btn.addEventListener('click', () => openDeleteConfirm(Number(btn.dataset.id)));
        });
    }

    function openCreateForm() {
        currentEditId = null;
        const config = Modelo.getTableConfig(currentTab);
        const { fkOptionsMap } = buildFkData(config);
        Vista.openFormModal(`NUEVO REGISTRO · ${config.title}`, config, fkOptionsMap, null);
    }

    function openEditForm(id) {
        currentEditId = id;
        const config = Modelo.getTableConfig(currentTab);
        const { fkOptionsMap } = buildFkData(config);
        const record = Modelo.getById(currentTab, id);
        if (!record) {
            Vista.showAlert('No se encontró el registro solicitado.', 'error');
            return;
        }
        Vista.openFormModal(`EDITAR #${id} · ${config.title}`, config, fkOptionsMap, record);
    }

    async function handleFormSubmit(e) {
        e.preventDefault();
        const config = Modelo.getTableConfig(currentTab);
        const data = {};

        // Validación de campos
        for (const f of config.fields) {
            const el = document.getElementById(`field-${f.name}`);
            const raw = el ? el.value.trim() : '';

            if (f.required && raw === '') {
                Vista.showFormError(`El campo "${f.label}" es obligatorio.`);
                return;
            }

            if (raw === '') {
                data[f.name] = null;
                continue;
            }

            if (f.type === 'number') {
                const num = Number(raw);
                if (Number.isNaN(num)) {
                    Vista.showFormError(`El campo "${f.label}" debe ser un número válido.`);
                    return;
                }
                if (f.min !== undefined && num < f.min) {
                    Vista.showFormError(`El campo "${f.label}" no puede ser menor que ${f.min}.`);
                    return;
                }
                if (f.max !== undefined && num > f.max) {
                    Vista.showFormError(`El campo "${f.label}" no puede ser mayor que ${f.max}.`);
                    return;
                }
                data[f.name] = num;
            } else if (f.type === 'boolean' || f.type === 'fk') {
                data[f.name] = Number(raw);
            } else {
                data[f.name] = raw;
            }
        }

        try {
            if (currentEditId === null) {
                await Modelo.insert(currentTab, data);
                Vista.showAlert(`Registro añadido a ${config.title}.`);
            } else {
                await Modelo.update(currentTab, currentEditId, data);
                Vista.showAlert(`Registro #${currentEditId} actualizado en ${config.title}.`);
            }
            Vista.closeFormModal();
            renderCurrentTable('');
        } catch (err) {
            Vista.showFormError(`Error SQL: ${err.message}`);
        }
    }

    function openDeleteConfirm(id) {
        pendingDeleteId = id;
        const config = Modelo.getTableConfig(currentTab);
        Vista.openConfirmModal(`¿Deseas eliminar el registro #${id} de la tabla "${config.title}"?`);
    }

    async function handleConfirmDelete() {
        if (pendingDeleteId === null) return;
        const id = pendingDeleteId;
        pendingDeleteId = null;
        Vista.closeConfirmModal();

        try {
            await Modelo.remove(currentTab, id);
            Vista.showAlert(`Registro #${id} eliminado correctamente.`);
            renderCurrentTable('');
        } catch (err) {
            Vista.showAlert(
                `No se pudo eliminar el registro #${id}: ${err.message}. Verifica que no esté referenciado por otra tabla.`,
                'error'
            );
        }
    }

    return { init };
})();
