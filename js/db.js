
class HabitDB {
    constructor() {
        this.dbName = 'HabitTrackerDB';
        this.dbVersion = 1;
        this.db = null;
    }

    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.dbVersion);

            request.onerror = (event) => reject('Database error: ' + event.target.error);

            request.onsuccess = (event) => {
                this.db = event.target.result;
                resolve(this.db);
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                
                // Habits Store
                if (!db.objectStoreNames.contains('habits')) {
                    const habitsStore = db.createObjectStore('habits', { keyPath: 'id' });
                    habitsStore.createIndex('category', 'category', { unique: false });
                }

                // Logs Store
                if (!db.objectStoreNames.contains('logs')) {
                    const logsStore = db.createObjectStore('logs', { keyPath: 'id' });
                    logsStore.createIndex('habitId', 'habitId', { unique: false });
                    logsStore.createIndex('date', 'date', { unique: false });
                    // Compound index for quick lookup
                    logsStore.createIndex('habit_date', ['habitId', 'date'], { unique: true });
                }
            };
        });
    }

    // --- HABITS ---
    async getHabits() {
        return this._getAll('habits');
    }

    async addHabit(habit) {
        habit.id = habit.id || 'h_' + Date.now().toString(36) + Math.random().toString(36).substr(2);
        habit.created = habit.created || new Date().toISOString();
        return this._put('habits', habit);
    }

    async updateHabit(habit) {
        return this._put('habits', habit);
    }

    async deleteHabit(id) {
        await this._delete('habits', id);
        // Delete associated logs
        const logs = await this.getLogsByHabit(id);
        for (const log of logs) {
            await this._delete('logs', log.id);
        }
    }

    // --- LOGS ---
    async getLogs() {
        return this._getAll('logs');
    }

    async getLogsByDate(dateStr) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['logs'], 'readonly');
            const store = transaction.objectStore('logs');
            const index = store.index('date');
            const request = index.getAll(dateStr);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async getLogsByHabit(habitId) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['logs'], 'readonly');
            const store = transaction.objectStore('logs');
            const index = store.index('habitId');
            const request = index.getAll(habitId);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async saveLog(log) {
        // Find existing to overwrite or create new
        const existing = await this.getLogByHabitAndDate(log.habitId, log.date);
        if (existing) {
            log.id = existing.id;
        } else {
            log.id = 'l_' + Date.now().toString(36) + Math.random().toString(36).substr(2);
        }
        return this._put('logs', log);
    }

    async getLogByHabitAndDate(habitId, dateStr) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['logs'], 'readonly');
            const store = transaction.objectStore('logs');
            const index = store.index('habit_date');
            const request = index.get([habitId, dateStr]);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    // --- HELPER METHODS ---
    _getAll(storeName) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    _put(storeName, item) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.put(item);
            request.onsuccess = () => resolve(item);
            request.onerror = () => reject(request.error);
        });
    }

    _delete(storeName, id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.delete(id);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    // --- IMPORT / EXPORT ---
    async exportData() {
        const habits = await this.getHabits();
        const logs = await this.getLogs();
        return JSON.stringify({ habits, logs });
    }

    async importData(jsonData) {
        const data = JSON.parse(jsonData);
        if (data.habits && Array.isArray(data.habits)) {
            for (const h of data.habits) await this._put('habits', h);
        }
        if (data.logs && Array.isArray(data.logs)) {
            for (const l of data.logs) await this._put('logs', l);
        }
    }

    async resetData() {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['habits', 'logs'], 'readwrite');
            transaction.objectStore('habits').clear();
            transaction.objectStore('logs').clear();
            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject();
        });
    }
}
const db = new HabitDB();
