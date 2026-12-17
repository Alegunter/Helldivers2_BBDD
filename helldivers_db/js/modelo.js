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

    return {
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