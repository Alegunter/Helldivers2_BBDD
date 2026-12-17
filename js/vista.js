/**
 * Vista MVC: Renderizado de interfaz, tablas, formularios, modales y alertas.
 */
const Vista = (() => {
    const contentArea = () => document.getElementById('content-area');
    const pageTitle = () => document.getElementById('page-title');
    const pageSubtitle = () => document.getElementById('page-subtitle');
    const topBarActions = () => document.getElementById('top-bar-actions');
    const alertContainer = () => document.getElementById('alert-container');

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function setDbStatus(status, text) {
        const dot = document.getElementById('db-status-dot');
        const label = document.getElementById('db-status-text');
        dot.className = `dot ${status}`;
        label.textContent = text;
    }

    function setActiveNav(tabName) {
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabName);
        });
    }

    function showAlert(message, type = 'success') {
        const el = document.createElement('div');
        el.className = `alert alert-${type}`;
        el.innerHTML = `
            <span>${type === 'success' ? '✔' : '⚠'} ${escapeHtml(message)}</span>
            <button class="alert-close" aria-label="Cerrar">&times;</button>
        `;
        el.querySelector('.alert-close').addEventListener('click', () => el.remove());
        alertContainer().appendChild(el);
        setTimeout(() => {
            if (el.parentNode) el.remove();
        }, 5500);
    }

    function renderDashboard(stats, configs) {
        pageTitle().textContent = 'PANEL DE MANDO';
        pageSubtitle().textContent = 'Estado general del arsenal del Superdestructor';
        topBarActions().innerHTML = '';

        const cardsHtml = Object.keys(stats).map(table => {
            const cfg = configs[table];
            return `
                <div class="stat-card" data-open-tab="${table}">
                    <div class="stat-label">${cfg.icon} ${escapeHtml(cfg.title)}</div>
                    <div class="stat-value">${stats[table]}</div>
                    <div class="stat-hint">Haz clic para gestionar registros</div>
                </div>
            `;
        }).join('');

        contentArea().innerHTML = `
            <div class="stats-grid">${cardsHtml}</div>
            <div class="terminal-banner">
                <h3>DIRECTIVA DE LA SUPER TIERRA</h3>
                <p>Base de datos SQLite local operando en memoria con persistencia automática en IndexedDB. Las restricciones de clave ajena (FOREIGN KEY ON DELETE RESTRICT) están activas para proteger la integridad del arsenal.</p>
            </div>
        `;
    }

    function renderTableView(tableName, config, rows, fkLookupMaps, searchTerm = '') {
        pageTitle().textContent = `${config.icon} ${config.title.toUpperCase()}`;
        pageSubtitle().textContent = config.subtitle;
        topBarActions().innerHTML = `
            <button class="btn-primary" id="btn-new-record">+ NUEVO REGISTRO</button>
        `;

        const headersHtml = `
            <th>ID</th>
            ${config.fields.map(f => `<th>${escapeHtml(f.label)}</th>`).join('')}
            <th>ACCIONES</th>
        `;

        const rowsHtml = rows.length === 0
            ? `<tr><td colspan="${config.fields.length + 2}" class="empty-cell">NO SE ENCONTRARON REGISTROS EN LA BASE DE DATOS.</td></tr>`
            : rows.map(row => `
                <tr>
                    <td><span class="badge">#${row.id}</span></td>
                    ${config.fields.map(f => `<td>${formatCellValue(row[f.name], f, fkLookupMaps)}</td>`).join('')}
                    <td>
                        <div class="actions-cell">
                            <button class="btn-icon edit" data-action="edit" data-id="${row.id}">✎ EDITAR</button>
                            <button class="btn-icon delete" data-action="delete" data-id="${row.id}">🗑</button>
                        </div>
                    </td>
                </tr>
            `).join('');

        contentArea().innerHTML = `
            <div class="table-toolbar">
                <div class="search-box">
                    <span>⌕</span>
                    <input type="text" id="search-input" placeholder="Buscar en ${escapeHtml(config.title)}..." value="${escapeHtml(searchTerm)}">
                </div>
                <div class="record-count">${rows.length} REGISTRO(S)</div>
            </div>
            <div class="table-wrapper">
                <table>
                    <thead><tr>${headersHtml}</tr></thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
        `;
    }

    function formatCellValue(value, field, fkLookupMaps) {
        if (value === null || value === undefined || value === '') {
            return '<span style="color:var(--text-muted)">—</span>';
        }
        if (field.type === 'boolean') {
            return Number(value) === 1
                ? '<span class="badge badge-bool-yes">SÍ</span>'
                : '<span class="badge badge-bool-no">NO</span>';
        }
        if (field.type === 'fk') {
            const map = fkLookupMaps[field.name] || {};
            const label = map[value];
            return label
                ? `<span class="badge">#${value} · ${escapeHtml(label)}</span>`
                : `<span class="badge">#${value}</span>`;
        }
        return escapeHtml(value);
    }

    function openFormModal(title, config, fkOptionsMap, record = null) {
        document.getElementById('modal-title').textContent = title;
        const fieldsContainer = document.getElementById('form-fields');
        const errorBox = document.getElementById('form-error');
        errorBox.classList.add('hidden');
        errorBox.textContent = '';

        fieldsContainer.innerHTML = config.fields.map(f => {
            const currentVal = record && record[f.name] !== null && record[f.name] !== undefined
                ? record[f.name]
                : '';
            const reqMark = f.required ? ' *' : '';

            if (f.type === 'boolean') {
                return `
                    <div class="form-group">
                        <label for="field-${f.name}">${escapeHtml(f.label)}${reqMark}</label>
                        <select id="field-${f.name}" name="${f.name}">
                            <option value="" ${currentVal === '' ? 'selected' : ''}>— Sin especificar —</option>
                            <option value="1" ${String(currentVal) === '1' ? 'selected' : ''}>Sí</option>
                            <option value="0" ${String(currentVal) === '0' ? 'selected' : ''}>No</option>
                        </select>
                    </div>
                `;
            }

            if (f.type === 'fk') {
                const options = fkOptionsMap[f.name] || [];
                const optsHtml = options.map(opt => `
                    <option value="${opt.id}" ${String(currentVal) === String(opt.id) ? 'selected' : ''}>
                        #${opt.id} — ${escapeHtml(opt.label || '(Sin nombre)')}
                    </option>
                `).join('');
                return `
                    <div class="form-group">
                        <label for="field-${f.name}">${escapeHtml(f.label)}${reqMark}</label>
                        <select id="field-${f.name}" name="${f.name}">
                            <option value="">— Ninguno (NULL) —</option>
                            ${optsHtml}
                        </select>
                    </div>
                `;
            }

            const minAttr = f.min !== undefined ? `min="${f.min}"` : '';
            const maxAttr = f.max !== undefined ? `max="${f.max}"` : '';
            return `
                <div class="form-group">
                    <label for="field-${f.name}">${escapeHtml(f.label)}${reqMark}</label>
                    <input
                        id="field-${f.name}"
                        name="${f.name}"
                        type="${f.type}"
                        value="${escapeHtml(currentVal)}"
                        ${f.required ? 'required' : ''}
                        ${minAttr}
                        ${maxAttr}
                    >
                </div>
            `;
        }).join('');

        document.getElementById('form-modal').classList.remove('hidden');
    }

    function closeFormModal() {
        document.getElementById('form-modal').classList.add('hidden');
    }

    function showFormError(message) {
        const errorBox = document.getElementById('form-error');
        errorBox.textContent = message;
        errorBox.classList.remove('hidden');
    }

    function openConfirmModal(message) {
        document.getElementById('confirm-message').textContent = message;
        document.getElementById('confirm-modal').classList.remove('hidden');
    }

    function closeConfirmModal() {
        document.getElementById('confirm-modal').classList.add('hidden');
    }

    function renderGalacticWar(data) {
        pageTitle().textContent = '☀ GUERRA GALÁCTICA';
        pageSubtitle().textContent = 'Órdenes Supremas y campañas activas de ataque y defensa';
        topBarActions().innerHTML = `
            <button class="btn-secondary" id="btn-refresh-gw">↻ ACTUALIZAR API</button>
        `;

        const ordersHtml = data.majorOrders.length === 0
            ? '<p class="empty-cell">No hay Órdenes Supremas activas en este momento.</p>'
            : data.majorOrders.map(mo => `
                <div class="mo-card">
                    <div class="mo-title">${escapeHtml(mo.title)}</div>
                    <p class="mo-brief">${escapeHtml(mo.briefing)}</p>
                    <div class="progress-bar-bg">
                        <div class="progress-bar-fill" style="width: ${mo.progressPct}%"></div>
                    </div>
                    <div class="campaign-stats">
                        <span>PROGRESO: ${mo.progressPct}%</span>
                        <span>${escapeHtml(mo.currentText)}</span>
                    </div>
                    <div class="mo-meta" style="margin-top:10px;">
                        <span class="badge">★ ${escapeHtml(mo.reward)}</span>
                        <span class="badge">⏱ ${escapeHtml(mo.expiresIn)}</span>
                    </div>
                </div>
            `).join('');

        const campaignsHtml = data.campaigns.length === 0
            ? '<p class="empty-cell">No hay campañas activas de ataque o defensa.</p>'
            : data.campaigns.map(c => `
                <div class="campaign-card ${c.isDefense ? 'defensa' : ''}">
                    <div class="campaign-header">
                        <div>
                            <div class="planet-name">${escapeHtml(c.planetName)}</div>
                            <div class="subtitle">${escapeHtml(c.sector)}</div>
                        </div>
                        <span class="campaign-tag ${c.isDefense ? 'defensa' : ''}">${escapeHtml(c.campaignType)}</span>
                    </div>
                    <div class="progress-bar-bg">
                        <div class="progress-bar-fill" style="width: ${c.progressPct}%"></div>
                    </div>
                    <div class="campaign-stats">
                        <span>PROGRESO: ${c.progressPct}%</span>
                        <span>HELLDIVERS: ${c.players.toLocaleString('es-ES')}</span>
                    </div>
                </div>
            `).join('');

        const fallbackNote = data.isFallback
            ? `<div class="alert alert-error" style="margin-bottom:14px;">
                <span>⚠ No se pudo conectar con api.helldivers2.dev en este entorno (posible restricción de red o CORS al abrir con file://). Mostrando datos de respaldo.</span>
               </div>`
            : '';

        contentArea().innerHTML = `
            ${fallbackNote}
            <div class="galactic-grid">
                <div class="panel-box">
                    <h3>★ ORDEN SUPREMA ACTUAL</h3>
                    ${ordersHtml}
                </div>
                <div class="panel-box">
                    <h3>⌖ CAMPAÑAS ACTIVAS (ATAQUE / DEFENSA)</h3>
                    <div class="campaign-list">${campaignsHtml}</div>
                </div>
            </div>
        `;
    }
    
    return {
        renderGalacticWar,
        setDbStatus,
        setActiveNav,
        showAlert,
        renderDashboard,
        renderTableView,
        openFormModal,
        closeFormModal,
        showFormError,
        openConfirmModal,
        closeConfirmModal
    };
})();
