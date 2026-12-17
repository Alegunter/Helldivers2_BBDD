/**
 * Modelo MVC: Metadatos de las tablas y operaciones CRUD en SQLite.
 */
const Modelo = (() => {
    const SCHEMA_CONFIG = {
        warbonds: {
            title: 'Warbonds',
            subtitle: 'Bonos de guerra y suministros de la Super Tierra',
            icon: '★',
            fields: [
                { name: 'nombre', label: 'Nombre', type: 'text', required: false },
                { name: 'coste', label: 'Coste (SC)', type: 'number', required: false },
                { name: 'tipo', label: 'Tipo', type: 'text', required: false },
                { name: 'fecha_salida', label: 'Fecha de salida', type: 'date', required: true }
            ]
        },
        armas: {
            title: 'Armas',
            subtitle: 'Armamento principal y secundario',
            icon: '⌖',
            fields: [
                { name: 'nombre', label: 'Nombre', type: 'text', required: true },
                { name: 'daño', label: 'Daño', type: 'number', required: false },
                { name: 'capacidad', label: 'Capacidad', type: 'number', required: false },
                { name: 'dps', label: 'DPS', type: 'number', required: false },
                { name: 'retroceso', label: 'Retroceso', type: 'number', required: false },
                { name: 'penetracion_armadura', label: 'Penetración (1-4)', type: 'number', min: 1, max: 4, required: false },
                { name: 'daño_elemental', label: 'Daño elemental', type: 'boolean', required: false },
                { name: 'warbond_id', label: 'Warbond', type: 'fk', refTable: 'warbonds', refLabel: 'nombre', required: false }
            ]
        },
        armas_apoyo: {
            title: 'Armas de Apoyo',
            subtitle: 'Armamento pesado desplegable',
            icon: '▲',
            fields: [
                { name: 'nombre', label: 'Nombre', type: 'text', required: false },
                { name: 'daño', label: 'Daño', type: 'number', required: false },
                { name: 'capacidad', label: 'Capacidad', type: 'number', required: false },
                { name: 'penetracion_armadura', label: 'Penetración de armadura', type: 'number', required: false },
                { name: 'warbond_id', label: 'Warbond', type: 'fk', refTable: 'warbonds', refLabel: 'nombre', required: false }
            ]
        },
        armaduras: {
            title: 'Armaduras',
            subtitle: 'Blindaje táctico y pasivas de combate',
            icon: '⬡',
            fields: [
                { name: 'nombre', label: 'Nombre', type: 'text', required: true },
                { name: 'proteccion', label: 'Protección', type: 'number', required: false },
                { name: 'velocidad', label: 'Velocidad', type: 'number', required: false },
                { name: 'nombre_pasiva', label: 'Nombre pasiva', type: 'text', required: false },
                { name: 'warbond_id', label: 'Warbond', type: 'fk', refTable: 'warbonds', refLabel: 'nombre', required: false }
            ]
        },
        ataque_orbital_aguila: {
            title: 'Ataque Orbital / Águila',
            subtitle: 'Bombardeos orbitales y apoyo aéreo Águila',
            icon: '☄',
            fields: [
                { name: 'nombre', label: 'Nombre', type: 'text', required: false },
                { name: 'coste', label: 'Coste', type: 'number', required: false },
                { name: 'donde_se_obtiene', label: 'Dónde se obtiene', type: 'text', required: false },
                { name: 'warbond_id', label: 'Warbond', type: 'fk', refTable: 'warbonds', refLabel: 'nombre', required: false }
            ]
        },
        estratagemas: {
            title: 'Estratagemas',
            subtitle: 'Códigos de despliegue táctico',
            icon: '⬇',
            fields: [
                { name: 'nombre', label: 'Nombre', type: 'text', required: true },
                { name: 'tipo', label: 'Tipo', type: 'text', required: false },
                { name: 'tiempo_enfriamiento', label: 'Enfriamiento (s)', type: 'number', required: false },
                { name: 'codigo_flechas', label: 'Código flechas', type: 'text', required: false },
                { name: 'arma_apoyo_id', label: 'Arma de apoyo', type: 'fk', refTable: 'armas_apoyo', refLabel: 'nombre', required: false },
                { name: 'ataque_orbital_aguila_id', label: 'Ataque Orbital/Águila', type: 'fk', refTable: 'ataque_orbital_aguila', refLabel: 'nombre', required: false }
            ]
        }
    };

    function execQuery(sql, params = []) {
        const db = DatabaseManager.getDB();
        const stmt = db.prepare(sql);
        stmt.bind(params);
        const rows = [];
        while (stmt.step()) {
            rows.push(stmt.getAsObject());
        }
        stmt.free();
        return rows;
    }

    function getTableConfig(tableName) {
        return SCHEMA_CONFIG[tableName];
    }

    function getAllTableNames() {
        return Object.keys(SCHEMA_CONFIG);
    }

    function getStats() {
        const stats = {};
        for (const table of getAllTableNames()) {
            const res = execQuery(`SELECT COUNT(*) AS total FROM ${table}`);
            stats[table] = res.length ? res[0].total : 0;
        }
        return stats;
    }

    function getForeignKeyOptions(refTable, refLabel) {
        return execQuery(`SELECT id, ${refLabel} AS label FROM ${refTable} ORDER BY id DESC`);
    }

    function getAll(tableName) {
        return execQuery(`SELECT * FROM ${tableName} ORDER BY id DESC`);
    }

    function getById(tableName, id) {
        const rows = execQuery(`SELECT * FROM ${tableName} WHERE id = ?`, [id]);
        return rows.length ? rows[0] : null;
    }

    async function insert(tableName, data) {
        const config = getTableConfig(tableName);
        const cols = config.fields.map(f => f.name);
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map(c => data[c]);

        const db = DatabaseManager.getDB();
        db.run(`INSERT INTO ${tableName} (${cols.join(', ')}) VALUES (${placeholders})`, values);
        await DatabaseManager.saveToIndexedDB();
    }

    async function update(tableName, id, data) {
        const config = getTableConfig(tableName);
        const cols = config.fields.map(f => f.name);
        const setClause = cols.map(c => `${c} = ?`).join(', ');
        const values = [...cols.map(c => data[c]), id];

        const db = DatabaseManager.getDB();
        db.run(`UPDATE ${tableName} SET ${setClause} WHERE id = ?`, values);
        await DatabaseManager.saveToIndexedDB();
    }

    async function remove(tableName, id) {
        const db = DatabaseManager.getDB();
        db.run(`DELETE FROM ${tableName} WHERE id = ?`, [id]);
        await DatabaseManager.saveToIndexedDB();
    }

    async function getGalacticWarData() {
        const API_BASE = 'https://api.helldivers2.dev/api/v1';
        const headers = {
            'Accept': 'application/json',
            'X-Super-Client': 'TerminalSES01-Helldivers2',
            'X-Super-Contact': 'alessandro.ct.9@gmail.com'
        };

        try {
            const [assignmentsRes, campaignsRes, planetsRes] = await Promise.all([
                fetch(`${API_BASE}/assignments`, { headers }),
                fetch(`${API_BASE}/campaigns`, { headers }),
                fetch(`${API_BASE}/planets`, { headers })
            ]);

            if (!assignmentsRes.ok || !campaignsRes.ok || !planetsRes.ok) {
                throw new Error(`HTTP ${assignmentsRes.status} / ${campaignsRes.status}`);
            }

            const assignments = await assignmentsRes.json();
            const campaigns = await campaignsRes.json();
            const planets = await planetsRes.json();

            const planetMap = {};
            if (Array.isArray(planets)) {
                planets.forEach(p => {
                    const idx = p.index ?? p.id;
                    if (idx !== undefined) planetMap[idx] = p;
                });
            }

            const formattedOrders = (Array.isArray(assignments) ? assignments : []).map(mo => {
                const tasks = Array.isArray(mo.tasks) ? mo.tasks : [];
                const progressList = Array.isArray(mo.progress) ? mo.progress : [];
                const firstTask = tasks[0] || {};
                const target = Number(firstTask.values?.[2] || firstTask.value || 100);
                const current = Number(progressList[0] ?? 0);
                const pct = target > 0 ? Math.min(100, Math.max(0, Math.round((current / target) * 100))) : 0;

                return {
                    title: mo.title || 'Orden Suprema Activa',
                    briefing: mo.briefing || mo.description || 'Despliegue táctico en curso por orden del Alto Mando.',
                    reward: mo.reward?.amount ? `${mo.reward.amount} Medallas` : 'Medallas de la Super Tierra',
                    expiresIn: mo.expiration || 'Tiempo restante activo',
                    progressPct: pct,
                    currentText: `${current.toLocaleString('es-ES')} / ${target.toLocaleString('es-ES')}`
                };
            });

            const formattedCampaigns = (Array.isArray(campaigns) ? campaigns : []).map(c => {
                const pIndex = c.planet?.index ?? c.planetIndex;
                const pInfo = planetMap[pIndex] || c.planet || {};
                const isDefense = Boolean(c.defense) || String(c.type || '').toLowerCase().includes('def');
                const maxHp = Number(pInfo.maxHealth || 1000000);
                const curHp = Number(pInfo.health ?? maxHp);
                const liberationPct = maxHp > 0
                    ? Math.min(100, Math.max(0, Number((((maxHp - curHp) / maxHp) * 100).toFixed(1))))
                    : 0;

                return {
                    planetName: pInfo.name || `Sector ${pIndex ?? 'Desconocido'}`,
                    sector: pInfo.sector || 'Espacio de la Super Tierra',
                    campaignType: isDefense ? 'DEFENSA' : 'ATAQUE / LIBERACIÓN',
                    isDefense,
                    players: Number(pInfo.statistics?.playerCount || c.players || 0),
                    progressPct: liberationPct
                };
            });

            return {
                isFallback: false,
                majorOrders: formattedOrders,
                campaigns: formattedCampaigns
            };
        } catch (err) {
            console.warn('Fallo al consultar API de Helldivers 2, usando respaldo local:', err);
            return {
                isFallback: true,
                majorOrders: [
                    {
                        title: 'CONTENCIÓN EN EL FRENTE GALÁCTICO',
                        briefing: 'Asegura los sectores clave y repele las ofensivas enemigas para mantener la estabilidad de la Super Tierra.',
                        reward: '50 Medallas',
                        expiresIn: 'Activo',
                        progressPct: 68,
                        currentText: '68%'
                    }
                ],
                campaigns: [
                    {
                        planetName: 'Malevelon Creek',
                        sector: 'Severin',
                        campaignType: 'ATAQUE / LIBERACIÓN',
                        isDefense: false,
                        players: 14250,
                        progressPct: 74.5
                    },
                    {
                        planetName: 'Super Earth',
                        sector: 'Sol',
                        campaignType: 'DEFENSA',
                        isDefense: true,
                        players: 28900,
                        progressPct: 42.0
                    }
                ]
            };
        }
    }
    
    return {
        getGalacticWarData,
        getTableConfig,
        getAllTableNames,
        getStats,
        getForeignKeyOptions,
        getAll,
        getById,
        insert,
        update,
        remove
    };
})();
