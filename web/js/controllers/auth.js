import { AppState } from '../core/state.js';
import { announceToScreenReader } from '../utils/helpers.js';
import { showToast } from '../components/ui.js';

export const AuthController = {
    modal: null,
    avatarGrid: null,
    pinView: null,
    selectionView: null,
    pinBoxes: [],
    selectedEncoder: null,

    init() {
        this.modal = document.getElementById('modal-auth-gateway');
        this.avatarGrid = document.getElementById('auth-avatar-grid');
        this.pinView = document.getElementById('auth-view-pin');
        this.selectionView = document.getElementById('auth-view-selection');
        this.pinBoxes = [
            document.getElementById('pin-1'),
            document.getElementById('pin-2'),
            document.getElementById('pin-3'),
            document.getElementById('pin-4')
        ];

        // Add a specialized container for "Action Verification" prompts
        this.actionPromptEl = document.getElementById('auth-action-prompt');

        this.setupEventListeners();
        this.setupRitual();
    },

    setupEventListeners() {
        // Back to selection
        document.getElementById('auth-btn-back').addEventListener('click', () => {
            this.showSelection();
        });

        // PIN Input Auto-focus & Logic
        this.pinBoxes.forEach((box, index) => {
            box.addEventListener('input', (e) => {
                if (e.target.value && index < 3) {
                    this.pinBoxes[index + 1].focus();
                }

                // If all filled, validate
                if (this.pinBoxes.every(b => b.value.length === 1)) {
                    this.validatePIN();
                }
            });

            box.addEventListener('keydown', (e) => {
                if (e.key === 'Backspace' && !e.target.value && index > 0) {
                    this.pinBoxes[index - 1].focus();
                }
            });
        });

        // Global shortcut: Alt+L to lock the application instantly
        window.addEventListener('keydown', (e) => {
            if (e.altKey && !e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'l') {
                e.preventDefault();
                this.lock();
            }
        });
    },

    async showGateway(isLock = true) {
        // Fetch encoders from API
        try {
            const encoders = await ApiClient.getEncoders();
            this.renderAvatarGrid(encoders);
            this.modal.showModal();
            this.showSelection();
        } catch (e) {
            console.error("Auth init failure", e);
        }
    },

    renderAvatarGrid(encoders) {
        this.avatarGrid.innerHTML = '';
        encoders.forEach(encoder => {
            const card = document.createElement('div');
            card.className = 'avatar-card';
            card.tabIndex = 0;
            card.innerHTML = `
                <img src="${encoder.photo_url || '/api/files/placeholder'}" class="avatar-img" alt="">
                <span class="avatar-name">${encoder.name}</span>
                <span class="neon-badge ${encoder.role === 'Admin' ? 'badge-admin' : 'badge-encoder'}">${encoder.role}</span>
            `;

            card.addEventListener('click', () => this.selectEncoder(encoder));
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    this.selectEncoder(encoder);
                }
            });

            this.avatarGrid.appendChild(card);
        });
    },

    selectEncoder(encoder) {
        this.selectedEncoder = encoder;

        // If no PIN required, just login (or run pending action)
        if (!encoder.pin_hash) {
            if (this.pendingAction) {
                const action = this.pendingAction;
                this.pendingAction = null;
                this.modal.close();
                action();
            } else {
                this.login(encoder);
            }
            return;
        }

        // Otherwise show PIN view
        document.getElementById('auth-pin-name').textContent = encoder.name;
        document.getElementById('auth-pin-avatar').src = encoder.photo_url || '/api/files/placeholder';
        document.getElementById('auth-pin-status').textContent = encoder.role;
        document.getElementById('auth-pin-status').className = `neon-badge ${encoder.role === 'Admin' ? 'badge-admin' : 'badge-encoder'}`;

        this.selectionView.style.display = 'none';
        this.pinView.style.display = 'block';
        this.clearPIN();
        this.pinBoxes[0].focus();
    },

    showSelection() {
        this.selectionView.style.display = 'block';
        this.pinView.style.display = 'none';
        this.clearPIN();
    },

    clearPIN() {
        this.pinBoxes.forEach(b => b.value = '');
        document.getElementById('pin-error').textContent = '';
        this.pinBoxes.forEach(b => b.classList.remove('error'));
    },

    async validatePIN() {
        const pin = this.pinBoxes.map(b => b.value).join('');
        const isValid = await ApiClient.validatePIN(this.selectedEncoder.name, pin);

        if (isValid) {
            if (this.pendingAction) {
                const action = this.pendingAction;
                this.pendingAction = null;
                this.modal.close();
                action();
            } else {
                this.login(this.selectedEncoder);
            }
        } else {
            this.pinBoxes.forEach(b => b.classList.add('error'));
            document.getElementById('pin-error').textContent = 'Incorrect PIN. Please try again.';
            this.clearPIN();
            this.pinBoxes[0].focus();
            announceToScreenReader("Incorrect PIN.");
        }
    },

    pendingAction: null,

    /**
     * Guards an action based on security toggles.
     * @param {string} toggleKey - The key in AppState.securityToggles
     * @param {function} successCallback - Function to run if authorized
     * @param {string} actionName - Human readable name for the prompt
     */
    async requestActionAuth(toggleKey, successCallback, actionName = "this action") {
        if (!AppState.securityToggles[toggleKey]) {
            successCallback();
            return;
        }

        // AppState.activeEncoder may be just a name string (e.g. "Admin"),
        // but selectEncoder() needs the full encoder object with pin_hash.
        // Fetch the encoder list and find the matching object.
        let encoderObj = AppState.activeEncoder;
        if (typeof encoderObj === 'string') {
            try {
                const encoders = await ApiClient.getEncoders();
                encoderObj = encoders.find(e => e.name === AppState.activeEncoder) || { name: AppState.activeEncoder, pin_hash: '' };
            } catch (e) {
                console.error("Failed to fetch encoders for action auth", e);
                encoderObj = { name: AppState.activeEncoder || 'Admin', pin_hash: '' };
            }
        }

        // If the encoder has no PIN set, run the action directly
        // (no point showing a modal if there's nothing to verify)
        if (!encoderObj.pin_hash) {
            successCallback();
            return;
        }

        // Encoder has a PIN — show the verification modal
        this.pendingAction = successCallback;
        this.selectedEncoder = encoderObj;

        // Prepare specialized overlay for Action Guard
        const titleEl = document.getElementById('auth-gateway-title');
        const subtitleEl = document.getElementById('auth-gateway-subtitle');
        if (titleEl) titleEl.textContent = "Security Verification Required";
        if (subtitleEl) subtitleEl.textContent = `Please enter your PIN to authorize ${actionName}.`;

        // Directly show PIN view for the current active encoder
        this.selectEncoder(encoderObj);

        // Important: Hide the 'Back' button during specialized action auth
        document.getElementById('auth-btn-back').style.visibility = 'hidden';

        this.modal.showModal();
    },

    async login(encoder) {
        AppState.activeEncoder = encoder;
        AppState.isLocked = false;
        this.modal.close();
        showToast(`Logged in as ${encoder.name}`);
        announceToScreenReader(`Login successful. Welcome ${encoder.name}.`);

        // Update UI stamps
        document.getElementById('current-view-title').textContent = `Registration (Encoder: ${encoder.name})`;
        
        // Phase C: Update sidebar footer
        const sidebarName = document.getElementById('sidebar-user-name');
        const sidebarRole = document.getElementById('sidebar-user-role');
        if (sidebarName) sidebarName.textContent = encoder.name;
        if (sidebarRole) sidebarRole.textContent = encoder.role || 'Encoder';
    },

    async lock() {
        try {
            await ApiClient.post("/auth/lock");
            AppState.isLocked = true;
            this.showGateway(true);
            announceToScreenReader("Application locked.");
        } catch (e) {
            console.error("Lock failed", e);
        }
    },

    // --- 3-Gate Ritual (Master Backdoor) ---
    ritualGate: 0,
    ritualInput: "",
    isRitualActive: false, // true when waiting for digit/Enter input

    // Gate definitions: each gate has a trigger key and a passkey.
    // Gate 1: Ctrl+Shift+Alt+L  →  356648031173
    // Gate 2: Ctrl+Shift+Alt+K  →  773692403
    // Gate 3: Ctrl+Shift+Alt+J  →  663927321
    gates: [
        { triggerKey: 'l', pass: "356648031173" },
        { triggerKey: 'k', pass: "773692403" },
        { triggerKey: 'j', pass: "663927321" }
    ],

    setupRitual() {
        // Use a single CAPTURE-PHASE listener so we intercept keys BEFORE
        // screen readers (JAWS/NVDA), PyWebView, or any modal can swallow them.
        window.addEventListener('keydown', (e) => {
            this._handleRitualKeydown(e);
        }, true); // <-- true = capture phase
    },

    _handleRitualKeydown(e) {
        // --- STATE 1: Waiting for a gate-trigger combo (Ctrl+Shift+Alt+Letter) ---
        if (!this.isRitualActive) {
            // Only proceed if all three modifiers are held
            if (!e.ctrlKey || !e.shiftKey || !e.altKey) return;

            const current = this.gates[this.ritualGate];
            if (!current) return;

            // Match using e.key (lowercase) for maximal compatibility.
            // When Ctrl+Shift+Alt are held, browsers may report the key
            // in upper or lower case — normalize to lowercase.
            const pressedKey = (e.key || '').toLowerCase();

            // Also check e.code as a fallback (e.g. 'KeyL' → 'l')
            const codeKey = (e.code || '').replace('Key', '').toLowerCase();

            if (pressedKey === current.triggerKey || codeKey === current.triggerKey) {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();

                // Activate input mode for this gate
                this.isRitualActive = true;
                this.ritualInput = "";
                const promptText = `Gate ${this.ritualGate + 1} of 3 active. Type your passkey and press Enter.`;
                showToast(promptText, "info");
                announceToScreenReader(promptText);
                this.playAudioFeedback('init');
            }
            return;
        }

        // --- STATE 2: Ritual is active — collecting digit input ---

        // Escape cancels the ritual entirely
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            this.cancelRitual();
            return;
        }

        // Enter submits the current gate's passkey
        if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            this.isRitualActive = false;
            this.validateRitualGate();
            return;
        }

        // Digit keys (0-9) — append to input
        if (/^[0-9]$/.test(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            this.ritualInput += e.key;
            this.playAudioFeedback('tick');
            return;
        }

        // Backspace — remove last digit
        if (e.key === 'Backspace') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (this.ritualInput.length > 0) {
                this.ritualInput = this.ritualInput.slice(0, -1);
            }
            return;
        }

        // Ignore any other keys but block them from reaching the page
        // while the ritual is active (prevents screen reader commands
        // from leaking through during gate input).
        if (!e.ctrlKey && !e.altKey) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
        }
    },

    cancelRitual() {
        this.isRitualActive = false;
        this.ritualGate = 0;
        this.ritualInput = "";
        showToast("Ritual cancelled.", "info");
        announceToScreenReader("Ritual cancelled. All gates reset.");
    },

    validateRitualGate() {
        const current = this.gates[this.ritualGate];
        if (this.ritualInput === current.pass) {
            this.ritualGate++;
            this.playAudioFeedback('success');

            if (this.ritualGate === this.gates.length) {
                this.grantMasterAccess();
            } else {
                const msg = `Gate ${this.ritualGate} of 3 unlocked! Press the next shortcut to continue.`;
                showToast(msg, "success");
                announceToScreenReader(msg);
            }
        } else {
            this.playAudioFeedback('fail');
            showToast("Incorrect passkey. Ritual reset.", "error");
            announceToScreenReader("Incorrect passkey. All gates have been reset.");
            this.ritualGate = 0;
            this.ritualInput = "";
        }
    },

    grantMasterAccess() {
        this.ritualGate = 0;
        this.ritualInput = "";
        this.isRitualActive = false;
        showToast("MASTER KEY ACCEPTED. Welcome, Developer.", "success");
        announceToScreenReader("Master key accepted. Full admin access granted.");
        // Force login as Admin (Developer Backdoor)
        this.login({ name: "Admin (Developer Backdoor)", role: "Admin", photo_url: "" });
    },

    playAudioFeedback(type) {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.connect(gain);
            gain.connect(ctx.destination);

            if (type === 'tick') {
                osc.frequency.value = 800;
                gain.gain.setValueAtTime(0.1, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
                osc.start();
                osc.stop(ctx.currentTime + 0.1);
            } else if (type === 'success') {
                osc.frequency.value = 1200;
                gain.gain.setValueAtTime(0.2, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
                osc.start();
                osc.stop(ctx.currentTime + 0.3);
            } else if (type === 'fail') {
                osc.frequency.value = 200;
                gain.gain.setValueAtTime(0.2, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
                osc.start();
                osc.stop(ctx.currentTime + 0.5);
            } else if (type === 'init') {
                osc.frequency.value = 600;
                osc.type = 'square';
                gain.gain.setValueAtTime(0.05, ctx.currentTime);
                osc.start();
                osc.stop(ctx.currentTime + 0.05);
            }
        } catch (audioErr) {
            // Silently fail if Web Audio isn't available
        }
    }
};
