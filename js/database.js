/**
 * Gestión de SQLite (sql.js) y persistencia en IndexedDB.
 */
const DatabaseManager = (() => {
    const IDB_NAME = 'Helldivers2SuperTierraDB';
    const IDB_VERSION = 1;
    const STORE_NAME = 'sqlite_store';
    const DB_KEY = 'database_bytes';
    const SQL_WASM_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/';

    let db = null;

    // Esquema adaptado estrictamente a SQLite respetando tablas, columnas, PK, FK y CHECK
    const SCHEMA_SQL = `
        CREATE TABLE IF NOT EXISTS warbonds (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT,
            coste INTEGER,
            tipo TEXT,
            fecha_salida DATE NOT NULL
        );

        CREATE TABLE IF NOT EXISTS armas_apoyo (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT,
            daño INTEGER,
            capacidad INTEGER,
            penetracion_armadura INTEGER,
            warbond_id INTEGER,
            FOREIGN KEY (warbond_id) REFERENCES warbonds(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS armas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            daño INTEGER,
            capacidad INTEGER,
            dps INTEGER,
            retroceso INTEGER,
            penetracion_armadura INTEGER CHECK (penetracion_armadura BETWEEN 1 AND 4),
            daño_elemental INTEGER CHECK (daño_elemental IN (0, 1) OR daño_elemental IS NULL),
            warbond_id INTEGER,
            FOREIGN KEY (warbond_id) REFERENCES warbonds(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS armaduras (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            proteccion INTEGER,
            velocidad INTEGER,
            nombre_pasiva TEXT,
            warbond_id INTEGER,
            FOREIGN KEY (warbond_id) REFERENCES warbonds(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS ataque_orbital_aguila (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT,
            coste INTEGER,
            donde_se_obtiene TEXT,
            warbond_id INTEGER,
            FOREIGN KEY (warbond_id) REFERENCES warbonds(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS estratagemas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            tipo TEXT,
            tiempo_enfriamiento INTEGER,
            codigo_flechas TEXT,
            arma_apoyo_id INTEGER,
            ataque_orbital_aguila_id INTEGER,
            FOREIGN KEY (arma_apoyo_id) REFERENCES armas_apoyo(id) ON DELETE RESTRICT,
            FOREIGN KEY (ataque_orbital_aguila_id) REFERENCES ataque_orbital_aguila(id) ON DELETE RESTRICT
        );
    `;

    // Datos iniciales ordenados respetando claves ajenas (PRAGMA foreign_keys = ON)
    const SEED_DATA_SQL = `
        INSERT INTO warbonds (nombre, coste, tipo, fecha_salida) VALUES
        ('Helldivers Mobilize!', 0, 'Estándar', '2024-02-08'),
        ('Cutting Edge', 1000, 'Premium', '2024-03-14');

        INSERT INTO armas (nombre, daño, capacidad, dps, retroceso, penetracion_armadura, daño_elemental, warbond_id) VALUES
        ('SMG-37 Defender', 70, 45, 606, 10, 2, 0, 1),
        ('SG-8P Punisher Plasma', 100, 10, 133, 110, 3, 1, 2);

        INSERT INTO armas_apoyo (nombre, daño, capacidad, penetracion_armadura, warbond_id) VALUES
        ('APW-1 Anti-Materiel Rifle', 450, 7, 4, NULL),
        ('MG-43 Machine Gun', 80, 150, 3, NULL);

        INSERT INTO armaduras (nombre, proteccion, velocidad, nombre_pasiva, warbond_id) VALUES
        ('CE-81 Juggernaut', 150, 50, 'Ingeniería', 2),
        ('FS-34 Exterminator', 100, 100, 'Ingeniería', 2);

        INSERT INTO ataque_orbital_aguila (nombre, coste, donde_se_obtiene, warbond_id) VALUES
        ('Eagle 500kg Bomb', 10000, 'Hangar del Superdestructor', NULL),
        ('Orbital Precision Strike', 1500, 'Puente del Superdestructor', NULL);

        INSERT INTO estratagemas (nombre, tipo, tiempo_enfriamiento, codigo_flechas, arma_apoyo_id, ataque_orbital_aguila_id) VALUES
        ('Reinforce', 'Misión', 120, 'UP_DOWN_RIGHT_LEFT_UP', NULL, NULL),
        ('Eagle 500kg Bomb', 'Águila', 15, 'UP_RIGHT_DOWN_DOWN_DOWN', NULL, 1),
        ('Orbital Precision Strike', 'Orbital', 80, 'RIGHT_RIGHT_UP', NULL, 2),
        ('APW-1 Anti-Materiel Rifle', 'Arma de Apoyo', 480, 'DOWN_LEFT_RIGHT_UP_DOWN', 1, NULL);
    `;

    function openIndexedDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(IDB_NAME, IDB_VERSION);
            request.onupgradeneeded = (event) => {
                const idb = event.target.result;
                if (!idb.objectStoreNames.contains(STORE_NAME)) {
                    idb.createObjectStore(STORE_NAME);
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async function loadFromIndexedDB() {
        const idb = await openIndexedDB();
        return new Promise((resolve, reject) => {
            const tx = idb.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const req = store.get(DB_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
    }

    async function saveToIndexedDB() {
        if (!db) return;
        const data = db.export();
        const idb = await openIndexedDB();
        return new Promise((resolve, reject) => {
            const tx = idb.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            const req = store.put(data, DB_KEY);
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        });
    }

    async function init() {
        const SQL = await initSqlJs({
            locateFile: (file) => `${SQL_WASM_CDN}${file}`
        });

        const savedData = await loadFromIndexedDB();
        if (savedData) {
            db = new SQL.Database(new Uint8Array(savedData));
        } else {
            try {
                const res = await fetch('./db/super_tierra_helldivers2.sqlite');
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const buffer = await res.arrayBuffer();
                db = new SQL.Database(new Uint8Array(buffer));
            } catch (err) {
                console.warn('No se pudo cargar el .sqlite del repositorio, creando base nueva:', err);
                db = new SQL.Database();
                db.run(SCHEMA_SQL);
                if (typeof SEED_DATA_SQL !== 'undefined') {
                    db.run(SEED_DATA_SQL);
                }
            }
            await saveToIndexedDB();
        }

        // Activar claves ajenas en cada conexión
        db.run('PRAGMA foreign_keys = ON;');
        db.run(SCHEMA_SQL);

        return db;
    }

    function getDB() {
        if (!db) {
            throw new Error('La base de datos aún no ha sido inicializada.');
        }
        // Garantizar siempre foreign_keys activas
        db.run('PRAGMA foreign_keys = ON;');
        return db;
    }

    function exportFile() {
        const binaryArray = getDB().export();
        const blob = new Blob([binaryArray], { type: 'application/x-sqlite3' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'super_tierra_helldivers2.sqlite';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    return {
        init,
        getDB,
        saveToIndexedDB,
        exportFile
    };
})();
