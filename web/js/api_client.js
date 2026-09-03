const API_BASE = window.location.origin + "/api";

const ApiClient = {
    /** Helper for standardized GET requests */
    async get(endpoint) {
        try {
            const res = await fetch(`${API_BASE}${endpoint}`, { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return await res.json();
        } catch (e) {
            console.error(`API GET Error: ${endpoint}`, e);
            throw e;
        }
    },

    /** Helper for standardized POST requests with JSON payloads */
    async post(endpoint, data) {
        try {
            const res = await fetch(`${API_BASE}${endpoint}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.detail || "Server error");
            }
            return await res.json();
        } catch (e) {
            console.error(`API POST Error: ${endpoint}`, e);
            throw e;
        }
    },

    /** Helper for file uploads (FormData specifically for photos/documents) */
    async upload(endpoint, formData) {
        try {
            const res = await fetch(`${API_BASE}${endpoint}`, {
                method: "POST",
                body: formData // Note: Content-Type is auto-set by browser when using FormData
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.detail || "Upload failed");
            }
            return await res.json();
        } catch (e) {
            console.error("Upload Error", e);
            throw e;
        }
    },

    /** Helper for standardized DELETE requests */
    async delete(endpoint) {
        try {
            const res = await fetch(`${API_BASE}${endpoint}`, {
                method: "DELETE"
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.detail || "Delete failed");
            }
            return await res.json();
        } catch (e) {
            console.error(`API DELETE Error: ${endpoint}`, e);
            throw e;
        }
    },

    /**
     * CRITICAL "HEARTBEAT" MECHANISM:
     * This ensures the user never types a 50-field form only to discover
     * the database engine died in the background.
     */
    async checkConnection() {
        try {
            const res = await fetch(`${API_BASE}/ping`, { cache: 'no-store' });
            return res.ok;
        } catch (e) {
            return false;
        }
    },

    /** Fetch all available encoders */
    async getEncoders() {
        return await this.get("/auth/encoders");
    },

    /** Validate PIN for a specific encoder */
    async validatePIN(name, pin) {
        return await this.post("/auth/verify", { name, pin });
    }
};
