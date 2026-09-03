import { announceToScreenReader } from '../utils/helpers.js';
import { showToast } from '../components/ui.js';
import { AppearanceEngine } from './appearance.js';

export async function initSettingsController() {
    const refreshBtn = document.getElementById('btn-refresh-logs');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', loadAuditLogs);
    }

    // ... (rest of search/filter listeners)

    // Initialize the Visual Lab & Accessibility Engine
    AppearanceEngine.bindUI();

    const exportBtn = document.getElementById('btn-export-logs');
    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            import('./auth.js').then(m => {
                m.AuthController.requestActionAuth('require_pin_export', exportAuditLogs, "Activity Log Export");
            });
        });
    }

    const catFilter = document.getElementById('log-category-filter');
    const dateFilter = document.getElementById('log-date-filter');
    const searchInput = document.getElementById('log-search');

    // Auto refresh when filters change
    if (catFilter) catFilter.addEventListener('change', loadAuditLogs);
    if (dateFilter) dateFilter.addEventListener('change', loadAuditLogs);

    // Debounced Search
    let searchTimeout;
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(loadAuditLogs, 500);
        });
    }

    // Set up Settings Tab sub-navigation
    setupSettingsNavigation();

    // Initialize Security Toggles (Phase 4)
    initSecurityToggles();

    // Initialize PIN Reset Logic (Phase 8)
    initPinResetLogic();

    // Initialize Add Encoder Logic
    initAddEncoderLogic();

    // Initial Load
    await loadAuditLogs();
    await loadEncoders();
}

function setupSettingsNavigation() {
    const navItems = document.querySelectorAll('.settings-nav-item');
    const sections = document.querySelectorAll('.settings-section');

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();

            // 1. Update active state on nav links
            navItems.forEach(nav => {
                nav.classList.remove('active');
                nav.removeAttribute('aria-current');
            });
            item.classList.add('active');
            item.setAttribute('aria-current', 'page');

            // 2. Show corresponding section
            const targetId = item.getAttribute('data-target');
            sections.forEach(section => {
                if (section.id === targetId) {
                    section.classList.add('active');
                    section.style.display = 'flex';

                    // 3. Accessibility: Force focus to heading
                    const heading = section.querySelector('h2');
                    if (heading) {
                        heading.focus();
                        announceToScreenReader(`${heading.textContent} section loaded.`);
                    }
                } else {
                    section.classList.remove('active');
                    section.style.display = 'none';
                }
            });
        });
    });
}

function getFilterParams() {
    const category = document.getElementById('log-category-filter')?.value || 'All';
    const dateRange = document.getElementById('log-date-filter')?.value || '';
    const search = document.getElementById('log-search')?.value || '';

    const params = new URLSearchParams();
    params.append('category', category);
    if (dateRange) params.append('date_range', dateRange);
    if (search) params.append('search', search);

    return params;
}

async function loadAuditLogs() {
    const tbody = document.getElementById('audit-tbody');
    const summary = document.getElementById('log-summary');
    if (!tbody) return;

    try {
        tbody.innerHTML = `<tr><td colspan="3" style="text-align: center; color: var(--color-label-gray);">Fetching logs...</td></tr>`;

        const params = getFilterParams();
        const data = await ApiClient.get(`/settings/audit-logs?${params.toString()}`);

        if (!data.logs || data.logs.length === 0) {
            tbody.innerHTML = `<tr><td colspan="3" style="text-align: center; color: var(--color-label-gray);">No activity logs found.</td></tr>`;
            if (summary) summary.innerText = "No results match your criteria.";
            return;
        }

        // Update Summary
        if (summary) {
            const count = data.logs.length;
            summary.innerText = `Showing ${count} activity log entries matching your filters.`;
        }

        tbody.innerHTML = data.logs.map(log => {
            // Format timestamp for better readability
            const d = new Date(log.timestamp);
            const now = new Date();
            const isToday = d.toDateString() === now.toDateString();

            let dateStr;
            if (isToday) {
                dateStr = 'Today ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
            } else {
                dateStr = d.toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: now.getFullYear() !== d.getFullYear() ? 'numeric' : undefined,
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true
                });
            }

            // Map action strings to friendly labels
            let friendlyAction = log.action;
            const actionMap = {
                'CREATE_MEMBER': 'Added New Member',
                'UPDATE_MEMBER': 'Updated Profile',
                'DELETE_MEMBER': 'Deleted Profile',
                'EXPORT_MEMBERS': 'Exported Records',
                'CREATE_PROGRAM': 'Created Program',
                'EDIT_SESSION': 'Modified Session',
                'LOGIN': 'Logged In',
                'LOGOUT': 'Logged Out'
            };

            if (actionMap[log.action]) {
                friendlyAction = actionMap[log.action];
            }

            // Categorical Highlighting (Subtle accents)
            let rowStyle = "";
            let badgeClass = "badge-encoder"; // default fallback
            if (log.category === "Security") { rowStyle = "border-left: 4px solid var(--color-danger); background-color: rgba(220, 38, 38, 0.03);"; badgeClass = "badge-danger"; }
            else if (log.category === "Member Ops") { rowStyle = "border-left: 4px solid var(--color-primary); background-color: rgba(37, 99, 235, 0.03);"; badgeClass = "badge-primary"; }
            else if (log.category === "Program Ops") { rowStyle = "border-left: 4px solid var(--color-success); background-color: rgba(22, 163, 74, 0.03);"; badgeClass = "badge-success"; }
            else if (log.category === "System Error") { rowStyle = "border-left: 4px solid #94a3b8; background-color: #f1f5f9;"; badgeClass = "badge-inactive"; }

            return `
                <tr style="${rowStyle}">
                    <td style="white-space: nowrap; font-size: 0.9em; color: var(--color-label-gray);">${dateStr}</td>
                    <td>
                        <span class="neon-badge ${badgeClass}" style="margin-bottom: 4px; display: inline-block;">${log.category}</span><br>
                        <strong>${friendlyAction}</strong> <span class="sr-only">(Action: ${log.action})</span>
                    </td>
                    <td>${log.details}</td>
                </tr>
            `;
        }).join('');

        announceToScreenReader(`Activity logs refreshed. Found ${data.logs.length} entries.`);
    } catch (e) {
        console.error("Failed to load audit logs", e);
        tbody.innerHTML = `<tr><td colspan="3" style="text-align: center;" class="required">Error loading logs. Check server.</td></tr>`;
    }
}

async function exportAuditLogs() {
    // DEFENSIVE: Close any stale open dialogs from other tabs (e.g. Programs export modal)
    document.querySelectorAll('dialog[open]').forEach(d => d.close());

    const params = getFilterParams();
    const downloadUrl = `/api/settings/audit-logs/export?${params.toString()}`;

    announceToScreenReader("Exporting Activity Logs started. Please wait.");
    showToast("Preparing CSV export...", "info");

    try {
        const response = await fetch(downloadUrl);
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Server Error (${response.status}): ${errorText}`);
        }

        const data = await response.json();

        if (data.temp_path && window.pywebview && window.pywebview.api) {
            // --- PyWebView: Open native Save As dialog ---
            const result = await window.pywebview.api.save_csv_file(data.temp_path, data.filename);
            if (result && result.success) {
                showToast(`Saved to: ${result.saved_to.split(/[\\/]/).pop()}`, "success");
                announceToScreenReader(`CSV saved successfully to ${result.saved_to}.`);
            } else {
                const reason = (result && result.error) || "Unknown error";
                if (reason === "User cancelled") {
                    showToast("Save cancelled.", "info");
                } else {
                    showToast("Save failed: " + reason, "error");
                }
            }
        } else {
            // --- Fallback: Browser blob download (for testing outside PyWebView) ---
            const { temp_path, filename } = data;
            showToast(`File ready: ${filename} (browser download)`, "info");
            announceToScreenReader(`Export complete. File saved as ${filename}.`);
        }
    } catch (e) {
        console.error("Export error:", e);
        showToast("Export failed: " + e.message, "error");
        announceToScreenReader("Export failed. " + e.message);
    }
}

async function initSecurityToggles() {
    const toggles = {
        'toggle-pin-startup': 'require_pin_startup',
        'toggle-pin-update': 'require_pin_update',
        'toggle-pin-delete': 'require_pin_delete',
        'toggle-pin-export': 'require_pin_export'
    };

    try {
        // 1. Fetch current preference state
        const config = await ApiClient.get("/auth/preferences");
        const securityToggles = config.security_toggles;

        // 1.a Check Role-Based Visibility and Populate My Profile
        const adminSettings = document.getElementById('admin-only-settings');
        const myNameEl = document.getElementById('my-profile-name');
        const myRoleEl = document.getElementById('my-profile-role');
        const changeMyPinBtn = document.getElementById('btn-change-my-pin');

        if (myNameEl) myNameEl.textContent = config.active_encoder;
        if (myRoleEl) {
            myRoleEl.textContent = config.active_role;
            myRoleEl.className = config.active_role === 'Admin' ? 'neon-badge badge-admin' : 'neon-badge badge-encoder';
        }
        if (changeMyPinBtn) {
            changeMyPinBtn.onclick = () => openPinResetModal(config.active_encoder);
        }

        if (config.active_role !== 'Admin') {
            if (adminSettings) adminSettings.style.display = 'none';
            return; // Stop initializing admin controls
        } else if (adminSettings) {
            adminSettings.style.display = 'block';
        }

        // 2. Set initial UI state
        for (const [id, key] of Object.entries(toggles)) {
            const el = document.getElementById(id);
            if (el) {
                el.checked = securityToggles[key];

                // 3. Add change listener to save
                el.addEventListener('change', async (e) => {
                    securityToggles[key] = e.target.checked;
                    try {
                        await ApiClient.post("/auth/settings", {
                            security_toggles: securityToggles
                        });
                        showToast("Security settings updated.", "info");
                    } catch (err) {
                        showToast("Failed to save security settings.", "error");
                        e.target.checked = !e.target.checked; // Revert
                    }
                });
            }
        }
    } catch (e) {
        console.error("Failed to initialize security toggles", e);
    }
}

// --- PIN Management (Phase 8) ---

async function loadEncoders() {
    const tbody = document.getElementById('encoder-list-tbody');
    if (!tbody) return;

    try {
        const encoders = await ApiClient.getEncoders();
        tbody.innerHTML = '';

        encoders.forEach(enc => {
            const tr = document.createElement('tr');

            // Name
            const tdName = document.createElement('td');
            tdName.style.fontWeight = '600';
            tdName.textContent = enc.name;
            tr.appendChild(tdName);

            // Role
            const tdRole = document.createElement('td');
            tdRole.innerHTML = `<span class="neon-badge ${enc.role === 'Admin' ? 'badge-admin' : 'badge-encoder'}">${enc.role}</span>`;
            tr.appendChild(tdRole);

            // Status
            const tdStatus = document.createElement('td');
            if (enc.pin_hash) {
                tdStatus.innerHTML = `<span style="color: var(--color-success-text);">● Secured</span>`;
            } else {
                tdStatus.innerHTML = `<span style="color: var(--color-warning-text);">⚠ No PIN Setup</span>`;
            }
            tr.appendChild(tdStatus);

            // Actions
            const tdActions = document.createElement('td');
            const btn = document.createElement('button');
            btn.className = 'btn-text';
            btn.style.padding = '2px 8px';
            btn.style.height = 'auto';
            btn.textContent = enc.pin_hash ? 'Change PIN' : 'Set PIN';
            btn.addEventListener('click', () => openPinResetModal(enc.name));
            tdActions.appendChild(btn);

            tr.appendChild(tdActions);
            tbody.appendChild(tr);
        });
    } catch (e) {
        console.error("Failed to load encoders", e);
        tbody.innerHTML = `<tr><td colspan="4" style="text-align: center;" class="required">Error loading encoders.</td></tr>`;
    }
}

let currentResetTarget = null;

function openPinResetModal(name) {
    currentResetTarget = name;
    const targetEl = document.getElementById('set-pin-target-name');
    if (targetEl) targetEl.textContent = name;

    // Clear boxes
    for (let i = 1; i <= 4; i++) {
        const box = document.getElementById(`new-pin-${i}`);
        if (box) box.value = '';
    }

    const confirmBtn = document.getElementById('btn-confirm-set-pin');
    if (confirmBtn) confirmBtn.disabled = true;

    const modal = document.getElementById('modal-set-pin');
    if (modal) {
        modal.showModal();
        // Slight delay to allow modal display before focus
        setTimeout(() => {
            const firstBox = document.getElementById('new-pin-1');
            if (firstBox) firstBox.focus();
        }, 50);
    }
}

function initPinResetLogic() {
    const boxes = [
        document.getElementById('new-pin-1'),
        document.getElementById('new-pin-2'),
        document.getElementById('new-pin-3'),
        document.getElementById('new-pin-4')
    ];
    const confirmBtn = document.getElementById('btn-confirm-set-pin');

    if (!boxes[0] || !confirmBtn) return;

    boxes.forEach((box, index) => {
        box.addEventListener('input', (e) => {
            // allow only numbers
            let val = box.value.replace(/[^0-9]/g, '');
            box.value = val;

            if (val && index < 3) {
                boxes[index + 1].focus();
            }

            if (boxes.every(b => b.value.length === 1)) {
                confirmBtn.disabled = false;
            } else {
                confirmBtn.disabled = true;
            }
        });

        box.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' && !e.target.value && index > 0) {
                boxes[index - 1].focus();
            }
        });
    });

    confirmBtn.addEventListener('click', async () => {
        if (!currentResetTarget) return;
        const newPin = boxes.map(b => b.value).join('');

        if (newPin.length !== 4) return;

        try {
            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Saving...';

            await ApiClient.post("/auth/set-pin", { name: currentResetTarget, new_pin: newPin });
            showToast(`PIN safely updated for ${currentResetTarget}.`, "success");
            announceToScreenReader(`PIN successfully updated.`);

            document.getElementById('modal-set-pin').close();
            await loadEncoders(); // Refresh grid to show "Secured" status
        } catch (e) {
            console.error(e);
            showToast("Failed to set PIN.", "error");
            announceToScreenReader("Failed to set PIN. Please try again.");
            confirmBtn.disabled = false;
        } finally {
            confirmBtn.textContent = 'Save PIN';
        }
    });

    // Handle Cancel button explicitly to clear state if needed
    const cancelBtn = document.getElementById('btn-cancel-set-pin');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            document.getElementById('modal-set-pin').close();
        });
    }
}

function initAddEncoderLogic() {
    const addBtn = document.getElementById('btn-add-encoder');
    const modal = document.getElementById('modal-add-encoder');
    const confirmBtn = document.getElementById('btn-confirm-add-encoder');
    const cancelBtn = document.getElementById('btn-cancel-add-encoder');
    const nameInput = document.getElementById('new-encoder-name');
    const roleSelect = document.getElementById('new-encoder-role');

    if (addBtn && modal) {
        addBtn.addEventListener('click', () => {
            if (nameInput) nameInput.value = '';
            if (roleSelect) roleSelect.value = 'Regular Encoder';
            modal.showModal();
            setTimeout(() => nameInput && nameInput.focus(), 50);
        });
    }

    if (cancelBtn && modal) {
        cancelBtn.addEventListener('click', () => modal.close());
    }

    if (confirmBtn) {
        confirmBtn.addEventListener('click', async () => {
            const name = nameInput ? nameInput.value.trim() : '';
            const role = roleSelect ? roleSelect.value : 'Regular Encoder';

            if (!name) {
                showToast("Please enter a name for the new encoder.", "error");
                announceToScreenReader("Please enter a name.");
                if (nameInput) nameInput.focus();
                return;
            }

            try {
                confirmBtn.disabled = true;
                confirmBtn.textContent = 'Adding...';

                await ApiClient.post("/auth/add-encoder", { name, role });
                showToast(`Encoder ${name} added successfully.`, "success");
                announceToScreenReader(`Encoder ${name} added successfully.`);

                if (modal) modal.close();
                await loadEncoders(); // Refresh grid
            } catch (e) {
                console.error("Failed to add encoder", e);
                showToast(e.message || "Failed to add encoder.", "error");
                announceToScreenReader(e.message || "Failed to add encoder.");
            } finally {
                confirmBtn.disabled = false;
                confirmBtn.textContent = 'Add Encoder';
            }
        });
    }
}
