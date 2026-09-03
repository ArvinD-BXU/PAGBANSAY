import { AppearanceEngine } from './controllers/appearance.js';

// Apply saved customization immediately to prevent FOUC
AppearanceEngine.init();

import { AppState } from './core/state.js';
import { setupGlobalShortcuts } from './core/shortcuts.js';
import { initNavigation, loadView } from './core/router.js';
import {
    initGlobalModalAccessibility,
    validateFormAccessible,
    showToast
} from './components/ui.js';
import {
    announceToScreenReader,
    calculateAge,
    initDateInputHandlers,
    populateSelect,
    renderCheckboxGrid
} from './utils/helpers.js';

// --- Import Feature Controllers ---
import { initRegistrationController } from './controllers/registration.js';
import { initRecordsController, openMember360, loadMemberForEdit } from './controllers/records.js';
import { initProgramsController } from './controllers/programs.js';
import { initAnalyticsController } from './controllers/analytics.js';
import { initSettingsController } from './controllers/settings.js';
import { AuthController } from './controllers/auth.js';

// --- Make core utilities globally accessible (used by inline HTML handlers or inter-module calls) ---
window.calculateAge = calculateAge;
window.announceToScreenReader = announceToScreenReader;
window.validateFormAccessible = validateFormAccessible;
window.showToast = showToast;
window.loadView = loadView;

// --- Expose feature logic globally (used by router and inter-module calls) ---
window.initRegistrationController = initRegistrationController;
window.initRecordsController = initRecordsController;
window.initProgramsController = initProgramsController;
window.initAnalyticsController = initAnalyticsController;
window.initSettingsController = initSettingsController;

window.openMember360 = openMember360;
window.loadMemberForEdit = loadMemberForEdit;


document.addEventListener("DOMContentLoaded", () => {
    // 1. Initialize core system mechanics
    initGlobalModalAccessibility();
    initNavigation();
    setupGlobalShortcuts();
    startHeartbeatMonitor();

    // 1b. Initialize Authentication and check Lock State
    AuthController.init();
    checkAppLockState();

    // 2. Load the default view (Registration tab) immediately on startup
    const navReg = document.getElementById('nav-registration');
    if (navReg) {
        navReg.click();
    }

    // 3. Bind the explicit Exit Application button for PyWebView
    const quitBtn = document.getElementById('btn-quit-app');
    const exitDialog = document.getElementById('modal-exit-confirm');
    const cancelExitBtn = document.getElementById('btn-cancel-exit');
    const confirmExitBtn = document.getElementById('btn-confirm-exit');
    if (quitBtn && exitDialog) {
        quitBtn.addEventListener('click', () => exitDialog.showModal());
    }
    if (cancelExitBtn && exitDialog) {
        cancelExitBtn.addEventListener('click', () => exitDialog.close());
    }
    if (confirmExitBtn && exitDialog) {
        confirmExitBtn.addEventListener('click', async () => {
            confirmExitBtn.disabled = true;
            confirmExitBtn.textContent = 'Closing…';
            exitDialog.close();

            try {
                if (window.pywebview?.api?.quit_application) {
                    const result = await window.pywebview.api.quit_application();
                    if (!result?.success) throw new Error(result?.error || 'The desktop window could not be closed.');
                } else {
                    // Browser fallback for development builds. Browsers may refuse
                    // to close a tab they did not open themselves.
                    window.close();
                    announceToScreenReader('Exit is available when running the desktop application.');
                }
            } catch (error) {
                confirmExitBtn.disabled = false;
                confirmExitBtn.textContent = 'Exit application';
                showToast(`Unable to exit application: ${error.message}`, 'error');
                announceToScreenReader(`Unable to exit application. ${error.message}`);
            }
        });
    }

    // 4. Bind Switch Account button (Phase 3/4)
    const switchBtn = document.getElementById('btn-switch-account');
    if (switchBtn) {
        switchBtn.addEventListener('click', () => {
            AuthController.showGateway(true);
        });
    }
});

/**
 * Checks if the application should be locked on startup based on
 * persistent preferences.
 */
async function checkAppLockState() {
    try {
        // Query server for startup state
        const prefs = await ApiClient.get("/auth/preferences");
        AppState.securityToggles = prefs.security_toggles;

        if (prefs.is_locked || prefs.security_toggles.require_pin_startup) {
            AppState.isLocked = true;
            AuthController.showGateway(true);
        } else {
            // Frictionless start: Use last active encoder or default Admin
            AppState.activeEncoder = prefs.active_encoder;
            document.getElementById('current-view-title').textContent = `Registration (Encoder: ${prefs.active_encoder || 'Admin'})`;
        }
    } catch (e) {
        console.error("Startup lock check failed", e);
        // Fail-safe: Show login if we can't be sure
        AuthController.showGateway(true);
    }
}


/**
 * Background loop checking the connection status to the backend.
 * Provides accessible alerts if the connection drops.
 */
function startHeartbeatMonitor() {
    const statusEl = document.getElementById('connection-status');
    if (!statusEl) return;

    let wasOffline = false;

    setInterval(async () => {
        try {
            // Assumes ApiClient is attached to window from index.html
            if (typeof ApiClient !== 'undefined' && ApiClient.checkConnection) {
                const isOnline = await ApiClient.checkConnection();
                if (isOnline) {
                    if (wasOffline) {
                        // Recovered!
                        statusEl.className = 'status-indicator online';
                        statusEl.innerHTML = 'Connected';
                        wasOffline = false;
                        window.announceToScreenReader("Database connection restored.");
                    }
                } else {
                    if (!wasOffline) {
                        // Dropped!
                        statusEl.className = 'status-indicator offline';
                        statusEl.innerHTML = 'Database Offline! Data will not save.';
                        wasOffline = true;
                        window.announceToScreenReader("CRITICAL WARNING: The local database connection was lost.");
                    }
                }
            }
        } catch (e) {
            // Assume offline if checkConnection throws heavily
            if (!wasOffline) {
                statusEl.className = 'status-indicator offline';
                statusEl.innerHTML = 'Database Offline! Data will not save.';
                wasOffline = true;
                window.announceToScreenReader("CRITICAL WARNING: The local database connection was lost.");
            }
        }
    }, 5000); // Pulse every 5 seconds
}
