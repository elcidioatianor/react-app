// Helper: coluna TEXT que guarda JSON (MariaDB/SQLite)
module.exports = (DataTypes, field, fallback = null) => ({
    type: DataTypes.TEXT,
    get() {
        const raw = this.getDataValue(field);
        if (raw == null) return fallback;
        try { return JSON.parse(raw); } catch { return fallback; }
    },
    set(value) {
        this.setDataValue(field, value == null ? null : JSON.stringify(value));
    },
});
