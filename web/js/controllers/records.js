import { announceToScreenReader, populateSelect, renderChunked, debounce, setListBusy } from '../utils/helpers.js';
import { showToast } from '../components/ui.js';

export async function initRecordsController() {
    try {
        const constants = await ApiClient.get('/constants');
        populateSelect('filter_barangay', constants.barangays, '- ALL -');
        populateSelect('filter_civil', constants.civil_status, '- ALL -');
        populateSelect('filter_disability', constants.disabilities, '- ALL -');
        populateSelect('filter_edu', constants.education, '- ALL -');
        populateSelect('filter_voter', constants.voter_status, '- ALL -');
        populateSelect('filter_role', constants.org_positions, '- ALL -');

        const form = document.getElementById('search-filters');
        if (form) {
            // --- Advanced Filters Toggle ---
            const btnToggleAdv = document.getElementById('btn-toggle-adv-filters');
            const advContainer = document.getElementById('advanced-filters-container');
            if (btnToggleAdv && advContainer) {
                btnToggleAdv.addEventListener('click', () => {
                    const isHidden = advContainer.style.display === 'none';
                    advContainer.style.display = isHidden ? 'block' : 'none';
                    btnToggleAdv.textContent = isHidden ? 'Hide Advanced Filters ▲' : 'Show Advanced Filters ▼';
                });
            }

            // --- Cancellation Tokens (prevent search storms) ---
            let currentRenderToken = null; // Cancels in-progress rendering
            let currentAbortController = null; // Cancels in-flight HTTP requests

            // --- Item builder for incremental HTML generation ---
            const fallbackSvg = `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='50' height='50'><rect fill='%23f1f5f9' width='50' height='50'/><text fill='%2394a3b8' x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='24'>👤</text></svg>`;
            function buildMemberRow(m) {
                const pwdId = m[0] || m.pwd_id || '';
                const name = `${m[1] || ''} ${m[3] || ''}`;
                const brgy = m[12] || 'Unassigned';
                const status = m[15] || 'Active';
                let avatarSrc = fallbackSvg;
                if (m[26]) {
                    const filename = m[26].split(/[\\/]/).pop();
                    if (filename) avatarSrc = `/images/${filename}`;
                }
                return `
                <li class="list-item envelope-card" role="option" tabindex="-1" data-id="${pwdId}" style="display: grid; grid-template-columns: 50px 2fr 1.5fr 1fr 40px; gap: 16px; align-items: center; cursor: pointer; border-bottom: 1px solid #e2e8f0; border-radius: 0; padding: 8px 16px;">
                    <div class="record-avatar-container" style="flex-shrink: 0;">
                        <img src="${avatarSrc}" alt="Avatar for ${name}" class="record-avatar" onerror="this.src='${fallbackSvg.replace(/'/g, "\\'")}'" loading="lazy">
                    </div>
                    <div style="overflow: hidden;">
                        <div style="font-weight: 600; font-size: 1.05rem; color: #0f172a;" class="ellipsis-text">${name}</div>
                        <div style="font-size: 0.85em; color: #475569;"><span aria-hidden="true">🆔</span> ${pwdId}</div>
                    </div>
                    <div style="font-size: 0.9em; color: #475569;" class="ellipsis-text"><span aria-hidden="true">📍</span> ${brgy}</div>
                    <div style="font-size: 0.9em; color: #475569;" class="ellipsis-text"><span aria-hidden="true">🟢</span> ${status}</div>
                    <button class="btn-kebab flex-shrink-0" aria-haspopup="menu" aria-label="More options for ${name}" title="More options for ${name}" tabindex="-1" style="background: none; border: none; font-size: 1.5rem; cursor: pointer; color: #64748b; text-align: right; font-weight: bold;">⋮</button>
                    <div class="sr-only">Press Space to view profile, Enter to edit, or Shift+F10 for options.</div>
                </li>`;
            }

            // --- Core search function ---
            async function doSearch() {
                // 1. Cancel any in-progress rendering immediately
                if (currentRenderToken) currentRenderToken.cancel();

                // 2. Abort any in-flight HTTP request
                if (currentAbortController) currentAbortController.abort();
                currentAbortController = new AbortController();

                const formData = new FormData(form);
                const queryParams = new URLSearchParams();
                formData.forEach((value, key) => {
                    if (value && value !== '- ALL -') {
                        if (key === 'status_filter') {
                            queryParams.append('active_only', value === 'active' ? 'true' : 'false');
                        } else {
                            queryParams.append(key, value);
                        }
                    }
                });

                // --- Build Active Filter Chips (Phase C) ---
                const activeChips = [];
                formData.forEach((value, key) => {
                    if (value && value !== '- ALL -') {
                        if (key === 'status_filter') {
                            if (value === 'active') activeChips.push({ key, label: 'Active Members Only' });
                            else activeChips.push({ key, label: 'Include Deceased/Transferred' });
                        } else if (key === 'search_text') {
                            activeChips.push({ key, label: `Search: "${value}"` });
                        } else {
                            const el = form.elements[key];
                            if (el && el.options && el.selectedIndex > -1) {
                                activeChips.push({ key, label: el.options[el.selectedIndex].text });
                            } else {
                                activeChips.push({ key, label: value });
                            }
                        }
                    }
                });

                const chipsContainer = document.getElementById('active-filters-container');
                if (chipsContainer) {
                    if (activeChips.length > 0) {
                        chipsContainer.innerHTML = activeChips.map(c => `
                            <span class="neon-badge badge-primary" style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; font-size: 0.8em; border-radius: 16px;">
                                ${c.label}
                                <button type="button" class="btn-remove-chip" data-key="${c.key}" style="background: none; border: none; color: inherit; cursor: pointer; padding: 0; font-size: 1.2em; line-height: 1;" aria-label="Remove filter ${c.label}">&times;</button>
                            </span>
                        `).join('') + `<button type="button" class="btn-text" id="btn-clear-all-chips" style="font-size: 0.8em; padding: 4px 8px;">Clear All</button>`;
                        
                        chipsContainer.querySelectorAll('.btn-remove-chip').forEach(btn => {
                            btn.addEventListener('click', (e) => {
                                const key = e.currentTarget.getAttribute('data-key');
                                const el = form.elements[key];
                                if (el) {
                                    if (el.tagName === 'SELECT') el.value = (key === 'status_filter') ? 'active' : '- ALL -';
                                    else el.value = '';
                                    doSearch();
                                }
                            });
                        });
                        const clearAll = document.getElementById('btn-clear-all-chips');
                        if (clearAll) {
                            clearAll.addEventListener('click', () => {
                                form.reset();
                                doSearch();
                            });
                        }
                    } else {
                        chipsContainer.innerHTML = '';
                    }
                }
                // --- End Chips ---

                const tbody = document.getElementById('records-tbody');
                const countDisplay = document.getElementById('records-count-display');
                if (!tbody) return;

                // 3. Show loading state immediately so user knows something is happening
                setListBusy(tbody, true);
                tbody.innerHTML = '<li class="list-item" style="text-align: center; color: #64748b; padding: 1rem;">Loading...</li>';

                try {
                    const data = await ApiClient.get(`/members?${queryParams.toString()}`, { signal: currentAbortController.signal });

                    if (!data.members || data.members.length === 0) {
                        tbody.innerHTML = '<li class="list-item" style="text-align: center; color: #64748b; padding: 1rem;">No records found.</li>';
                        setListBusy(tbody, false);
                        if (countDisplay) {
                            countDisplay.style.display = 'inline-block';
                            countDisplay.textContent = 'Showing 0 records';
                        }
                        return;
                    }

                    if (countDisplay) {
                        countDisplay.style.display = 'inline-block';
                        countDisplay.textContent = `Showing ${data.members.length} records`;
                    }

                    // 4. Start progressive + incremental rendering with the builder function
                    //    HTML is generated per-item inside each chunk, NOT all at once.
                    setListBusy(tbody, true);
                    currentRenderToken = renderChunked(tbody, data.members, 80, () => {
                        setListBusy(tbody, false);
                        announceToScreenReader(`Loaded ${data.members.length} records.`);
                    }, buildMemberRow);

                } catch (err) {
                    if (err.name === 'AbortError') return; // Intentional cancellation – silently ignore
                    console.error('Search failed', err);
                    tbody.innerHTML = '<li class="list-item" style="text-align: center; color: var(--color-danger-text); padding: 1rem;">Search failed. Please try again.</li>';
                    setListBusy(tbody, false);
                }
            }

            // 5. Form submission (Search button)
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                await doSearch();
            });

            // 6. EVENT DELEGATION on records tbody (attach once, works for all searches)
            const tbody = document.getElementById('records-tbody');
            if (tbody && !tbody._delegated) {
                tbody._delegated = true;

                tbody.addEventListener('click', async (e) => {
                    const kebab = e.target.closest('.btn-kebab');
                    const item = e.target.closest('.list-item');
                    if (!item) return;
                    const pwdId = item.getAttribute('data-id');
                    if (!pwdId) return;
                    if (kebab) { e.stopPropagation(); openRecordContextMenu(pwdId, item); return; }
                    item.focus();
                    e.preventDefault();
                    await window.openMember360(pwdId);
                });

                tbody.addEventListener('dblclick', async (e) => {
                    if (e.target.closest('.btn-kebab')) return;
                    const item = e.target.closest('.list-item');
                    if (!item) return;
                    const pwdId = item.getAttribute('data-id');
                    if (!pwdId) return;
                    e.preventDefault();
                    await window.loadMemberForEdit(pwdId);
                });

                tbody.addEventListener('contextmenu', (e) => {
                    const item = e.target.closest('.list-item');
                    if (!item) return;
                    const pwdId = item.getAttribute('data-id');
                    if (!pwdId) return;
                    e.preventDefault();
                    openRecordContextMenu(pwdId, item);
                });

                tbody.addEventListener('keydown', async (e) => {
                    const item = e.target.closest('.list-item');
                    if (!item) return;
                    const pwdId = item.getAttribute('data-id');
                    if (!pwdId) return;
                    if (e.key === ' ' || e.key === 'Spacebar') {
                        e.preventDefault();
                        await window.openMember360(pwdId);
                    } else if (e.key === 'Enter') {
                        e.preventDefault();
                        await window.loadMemberForEdit(pwdId);
                    } else if (e.key === 'ContextMenu' || e.key === 'Apps' || (e.shiftKey && e.key === 'F10')) {
                        e.preventDefault();
                        openRecordContextMenu(pwdId, item);
                    }
                });

                tbody.addEventListener('focusin', (e) => {
                    const item = e.target.closest('.list-item');
                    if (!item) return;
                    tbody.querySelectorAll('.list-item[aria-selected="true"]').forEach(i => i.setAttribute('aria-selected', 'false'));
                    tbody.querySelectorAll('.list-item[aria-current="true"]').forEach(i => i.setAttribute('aria-current', 'false'));
                    item.setAttribute('aria-selected', 'true');
                    item.setAttribute('aria-current', 'true');
                });

                tbody.addEventListener('focus', (e) => {
                    if (e.target === tbody) {
                        const firstItem = tbody.querySelector('.list-item');
                        if (firstItem) firstItem.focus();
                    }
                });
            }

            // 7. LIVE FILTER: All dropdowns and text inputs auto-trigger debounced search
            const debouncedSearch = debounce(doSearch, 400);
            form.querySelectorAll('select, input[type="text"], input[type="search"]').forEach(el => {
                el.addEventListener('change', debouncedSearch);
                if (el.tagName === 'INPUT') {
                    el.addEventListener('input', debouncedSearch);
                }
            });

            // 8. Initial load
            doSearch();

            // --- Live Excel Builder Export Logic ---
            const btnPrintList = document.getElementById('btn-print-list');
            const modalExport = document.getElementById('modal-export-records');
            if (btnPrintList && modalExport) {
                btnPrintList.addEventListener('click', () => {
                    if (window.renderRecordsExportFieldOptions) {
                        window.renderRecordsExportFieldOptions();
                    }
                    modalExport.showModal();
                });
            }

            const formExport = document.getElementById('form-export-records');
            if (formExport) {
                formExport.addEventListener('submit', async (e) => {
                    e.preventDefault();

                    const searchData = new FormData(form);
                    const filename = document.getElementById('export_records_filename').value;
                    const sheetTitle = document.getElementById('export_records_sheet_title').value;

                    const mappings = [];
                    try {
                        document.querySelectorAll('.export-records-field-cb:checked').forEach(cb => {
                            const id = cb.id.replace('chk_rec_', '');
                            const cell = document.getElementById(`cell_rec_${id}`).value;
                            mappings.push({
                                key: cb.dataset.key,
                                label: cb.dataset.label,
                                cell: cell
                            });
                        });
                    } catch (mapErr) {
                        showToast("Error mapping fields: " + mapErr.message, "error");
                        return;
                    }

                    const payload = {
                        filename: filename || 'Members_Registry_Export',
                        sheet_title: sheetTitle,
                        mappings: mappings,
                        filter_text: searchData.get('search_text') || "",
                        active_only: searchData.get('status_filter') === 'active',
                        filter_barangay: searchData.get('filter_barangay') === '- ALL -' ? null : searchData.get('filter_barangay'),
                        filter_civil: searchData.get('filter_civil') === '- ALL -' ? null : searchData.get('filter_civil'),
                        filter_gender: searchData.get('filter_gender') === '- ALL -' ? null : searchData.get('filter_gender'),
                        filter_disability: searchData.get('filter_disability') === '- ALL -' ? null : searchData.get('filter_disability'),
                        filter_education: searchData.get('filter_edu') === '- ALL -' ? null : searchData.get('filter_edu'),
                        filter_voter: searchData.get('filter_voter') === '- ALL -' ? null : searchData.get('filter_voter'),
                        filter_role: searchData.get('filter_role') === '- ALL -' ? null : searchData.get('filter_role')
                    };

                    const btnSubmit = document.getElementById('btn-confirm-records-export');
                    const originalText = btnSubmit.textContent;

                    import('./auth.js').then(m => {
                        m.AuthController.requestActionAuth('require_pin_export', async () => {
                            btnSubmit.textContent = 'Generating...';
                            btnSubmit.disabled = true;

                            try {
                                const res = await fetch('/api/members/export/live_excel', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify(payload)
                                });

                                if (!res.ok) {
                                    const errData = await res.json().catch(() => ({}));
                                    throw new Error(errData.detail || "Failed to generate export");
                                }

                                const data = await res.json();

                                if (data.temp_path && window.pywebview && window.pywebview.api) {
                                    const result = await window.pywebview.api.save_exported_file(data.temp_path, data.filename);
                                    if (result && result.success) {
                                        showToast("Saved successfully!", 'success');
                                        announceToScreenReader("Excel file saved successfully.");
                                        modalExport.close();
                                    } else {
                                        const reason = (result && result.error) || "Unknown error";
                                        if (reason === "User cancelled") {
                                            showToast("Save cancelled.", 'info');
                                        } else {
                                            showToast("Save failed: " + reason, 'error');
                                        }
                                    }
                                } else {
                                    showToast("File generated but native save dialog is unavailable.", 'info');
                                }
                            } catch (err) {
                                console.error(err);
                                showToast(err.message || "Network error generating Excel file.", 'error');
                            } finally {
                                btnSubmit.textContent = originalText;
                                btnSubmit.disabled = false;
                            }
                        }, "Excel Export");
                    });
                });
            }

            // Export Modal Focus Trap
            if (modalExport) {
                modalExport.addEventListener('keydown', (e) => {
                    if (e.key === 'Tab') {
                        const focusable = modalExport.querySelectorAll('input:not([disabled]):not([tabindex="-1"]), button:not([disabled]), [tabindex="0"]');
                        if (focusable.length === 0) return;
                        const first = focusable[0];
                        const last = focusable[focusable.length - 1];
                        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
                    }
                    if (e.key === 'Escape') modalExport.close();
                });
            }
        }
    } catch (e) {
        console.error("Failed to initialize records controller", e);
    }
}


// --- Member 360 Profile Logic ---
export async function openMember360(pwdId) {
    try {
        const encodedId = encodeURIComponent(pwdId);
        const [mRes, hRes] = await Promise.all([
            fetch(`/api/members/${encodedId}`),
            fetch(`/api/members/${encodedId}/history`)
        ]);

        if (!mRes.ok) throw new Error("Failed to fetch member details");

        const mData = await mRes.json();
        const hData = await hRes.json();
        const m = mData.member;

        // Header Identity
        const nameParts = [m[1], m[2], m[3], m[4]].filter(Boolean);
        document.getElementById('member-360-name').textContent = nameParts.join(' ').replace('  ', ' ');
        document.getElementById('m360-pwd-id').textContent = m[0] || 'Unknown ID';

        // Status Badges
        const statusBadge = document.getElementById('m360-status-badge');
        statusBadge.textContent = m[15] || 'Unknown';
        statusBadge.className = `m360-badge status-indicator ${m[15] === 'Active' ? 'online' : 'offline'}`;

        // Helper: Format Date Human-Readable (e.g., "Jan 1, 2000")
        const formatDate = (dateString) => {
            if (!dateString || dateString === 'Unknown' || dateString === '--') return null;
            const d = new Date(dateString);
            if (isNaN(d.getTime())) return null;
            return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        };

        // Helper: Set text and manage visibility of the container
        const setField = (containerId, textId, value) => {
            const container = document.getElementById(containerId);
            const textEl = document.getElementById(textId);
            const isInvalid = !value || value === 'Unknown' || value === 'N/A' || value === 'None Listed' || value === 'None / No Formal Schooling' || value === '--';

            if (isInvalid) {
                if (container) container.style.display = 'none';
            } else {
                if (container) container.style.display = 'block';
                if (container && container.style.display === 'none') container.style.display = '';
                if (textEl) textEl.textContent = value;
            }
            return !isInvalid;
        };

        // Identity
        const bDate = formatDate(m[5]);
        const hasDob = setField('item-dob', 'm360-birth-date', bDate);
        const hasSex = setField('item-sex', 'm360-sex', m[6]);
        const hasCivil = setField('item-civil', 'm360-civil', m[7]);
        const hasSolo = setField('item-solo', 'm360-solo', m[8]);
        document.getElementById('cat-identity').style.display = (hasDob || hasSex || hasCivil || hasSolo) ? 'block' : 'none';

        // Contact & Location
        const phoneVal = m[22] || m[21];
        const hasPhone = setField('item-phone', 'm360-phone', phoneVal);
        const hasEmail = setField('item-email', 'm360-email', m[23]);
        const hasBrgy = setField('item-brgy', 'm360-brgy', m[12]);
        const hasAddress = setField('item-address', 'm360-address', m[13]);
        document.getElementById('cat-location').style.display = (hasPhone || hasEmail || hasBrgy || hasAddress) ? 'block' : 'none';

        // Disability & Health
        const hasDisability = setField('item-disability', 'm360-disability', m[9]);
        const mobilityVal = m[10] || m[11];
        const hasMobility = setField('item-mobility', 'm360-mobility', mobilityVal);
        const hasBlood = setField('item-blood', 'm360-blood', m[24]);
        const hasContext = setField('item-context', 'm360-context', m[11]);
        document.getElementById('cat-health').style.display = (hasDisability || hasMobility || hasBlood || hasContext) ? 'block' : 'none';

        // Organization & Skills
        const hasEdu = setField('item-edu', 'm360-edu', m[16]);
        const hasSkill = setField('item-skill', 'm360-skill', m[14]);
        const hasScope = setField('item-scope', 'm360-scope', m[17]);
        const hasPosition = setField('item-position', 'm360-position', m[18]);
        document.getElementById('cat-org').style.display = (hasEdu || hasSkill || hasScope || hasPosition) ? 'block' : 'none';

        // Legal & Remarks
        const hasVoter = setField('item-voter', 'm360-voter', m[25]);
        const hasRemarks = setField('item-remarks', 'm360-remarks', m[27]);
        document.getElementById('cat-remarks').style.display = (hasVoter || hasRemarks) ? 'block' : 'none';

        // Emergency Contact
        const hasGuardName = setField('item-guardian', 'm360-guardian-name', m[19]);
        const hasGuardRel = setField('item-rel', 'm360-guardian-rel', m[20]);
        const hasGuardCon = setField('item-guardian-contact', 'm360-guardian-contact', m[21]);
        document.getElementById('cat-guardian').style.display = (hasGuardName || hasGuardRel || hasGuardCon) ? 'block' : 'none';

        // Photo
        const photoEl = document.getElementById('m360-photo');
        const fullName = nameParts.join(' ').replace('  ', ' ');
        if (m[26] && typeof m[26] === 'string' && m[26].trim() !== "") {
            const filename = m[26].split(/[\\/]/).pop();
            photoEl.src = `/master-images/${filename}`;
            photoEl.alt = `Profile photo of ${fullName}`;
        } else {
            photoEl.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%23cbd5e1"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>';
            photoEl.alt = "Placeholder profile photo";
        }

        // Aria Label for ID Badge
        document.getElementById('m360-pwd-id').setAttribute('aria-label', `PWD ID Number: ${m[0] || 'Unknown'}`);

        // Service History Timeline Feed
        const timeline = document.getElementById('m360-timeline');
        timeline.innerHTML = '';

        if (hData.history && hData.history.length > 0) {
            timeline.innerHTML = hData.history.map(item => {
                const dateNum = item[1] ? new Date(item[1]) : null;
                const formattedDate = dateNum && !isNaN(dateNum) ? dateNum.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date Unknown';

                return `
                <div class="m360-timeline-item" role="listitem" tabindex="0">
                    <div class="m360-timeline-dot" aria-hidden="true"></div>
                    <div class="m360-timeline-date">${formattedDate}</div>
                    <div class="m360-timeline-content">
                        <strong>${item[2] || 'Activity'}</strong><br/>
                        <span style="color:#64748b; font-size: 0.85em;">${item[0] || 'Program'}</span>
                    </div>
                </div>`;
            }).join('');
        } else {
            timeline.innerHTML = '<div class="m360-timeline-empty">No recorded service history or interventions yet.</div>';
        }

        // Edit Button Logic (Using the top button)
        const editBtn = document.getElementById('btn-edit-member');
        const newEditBtn = editBtn.cloneNode(true);
        editBtn.parentNode.replaceChild(newEditBtn, editBtn);
        newEditBtn.addEventListener('click', async () => {
            document.getElementById('modal-member-360').close();
            await window.loadMemberForEdit(pwdId);
        });

        announceToScreenReader(`Opened Member 360 profile for ${nameParts.join(' ')}`);
        document.getElementById('modal-member-360').showModal();

    } catch (e) {
        console.error(e);
        showToast("Unable to open Member 360 profile.", 'error');
    }
}

function openRecordContextMenu(pwdId, anchorElement) {
    if (!pwdId) return;

    const existingMenu = document.getElementById('record-context-menu');
    if (existingMenu) existingMenu.remove();

    const menu = document.createElement('div');
    menu.id = 'record-context-menu';
    menu.className = 'context-menu card';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Record Options');

    menu.innerHTML = `
        <button class="context-item" role="menuitem" tabindex="0" data-action="view">
            <span>👁️</span> View Member 360
        </button>
        <button class="context-item" role="menuitem" tabindex="-1" data-action="edit">
            <span>✏️</span> Edit Profile
        </button>
        <div style="border-top: 1px solid #e2e8f0; margin: 4px 0;"></div>
        <button class="context-item" role="menuitem" tabindex="-1" data-action="delete" style="color: var(--color-danger-text);">
            <span>🗑️</span> Delete Member
        </button>
    `;

    document.body.appendChild(menu);

    const rect = anchorElement.getBoundingClientRect();
    menu.style.position = 'fixed';
    menu.style.top = `${rect.top + 30}px`;
    menu.style.left = `${rect.right - Math.min(180, rect.width)}px`;
    menu.style.zIndex = '9999';

    const items = Array.from(menu.querySelectorAll('.context-item'));
    items[0].focus();

    announceToScreenReader('Record options menu opened. Use arrow keys to navigate, Enter to select, Escape to close.');

    const escListener = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            closeMenu(true);
        }
    };

    const closeListener = (e) => {
        if (!menu.contains(e.target)) {
            closeMenu(false);
        }
    };

    function closeMenu(restoreFocus = true) {
        document.removeEventListener('keydown', escListener);
        document.removeEventListener('click', closeListener);
        menu.remove();
        if (restoreFocus && anchorElement && document.body.contains(anchorElement)) {
            anchorElement.focus();
        }
    }

    menu.addEventListener('keydown', (e) => {
        const currentFocus = document.activeElement;
        const index = items.indexOf(currentFocus);
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            const next = index + 1 < items.length ? index + 1 : 0;
            items[next].focus();
            items[next].setAttribute('tabindex', '0');
            items[index].setAttribute('tabindex', '-1');
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const prev = index - 1 >= 0 ? index - 1 : items.length - 1;
            items[prev].focus();
            items[prev].setAttribute('tabindex', '0');
            items[index].setAttribute('tabindex', '-1');
        }
    });

    items.forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const action = e.currentTarget.getAttribute('data-action');
            if (action === 'view') {
                closeMenu(false);
                await window.openMember360(pwdId);
            } else if (action === 'edit') {
                closeMenu(false);
                await window.loadMemberForEdit(pwdId);
            } else if (action === 'delete') {
                closeMenu(true);
                handleDeleteMember(pwdId);
            }
        });

        btn.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                btn.click();
            }
        });
    });

    // Close on outside click
    requestAnimationFrame(() => {
        document.addEventListener('click', closeListener);
        document.addEventListener('keydown', escListener);
    });
}

function handleDeleteMember(pwdId) {
    import('./auth.js').then(m => {
        m.AuthController.requestActionAuth('require_pin_delete', async () => {
            if (confirm(`Are you SURE you want to permanently delete member ${pwdId}? This cannot be undone.`)) {
                try {
                    await ApiClient.delete(`/members/${encodeURIComponent(pwdId)}`);
                    showToast("Member deleted successfully.", "success");
                    document.getElementById('search-filters').dispatchEvent(new Event('submit'));
                } catch (e) {
                    showToast("Failed to delete member: " + e.message, "error");
                }
            }
        }, "Member Deletion");
    });
}

export async function loadMemberForEdit(pwdId) {
    if (!pwdId) return;
    try {
        announceToScreenReader('Loading member edit form...');

        const m360Modal = document.getElementById("modal-member-360");
        if (m360Modal && m360Modal.open) m360Modal.close();

        const regLink = document.querySelector('.nav-links button[id="nav-registration"]');
        if (regLink) {
            regLink.click();
        } else {
            await window.loadView('registration', document.getElementById('current-view-title'));
            document.querySelectorAll('.nav-links button').forEach(b => b.classList.remove('active'));
        }

        setTimeout(async () => {
            const form = document.getElementById('registration-form');
            if (!form) {
                showToast("Edit form not ready.", "error");
                return;
            }

            const data = await ApiClient.get(`/members/${encodeURIComponent(pwdId)}`);
            if (!data || !data.member) throw new Error("Member not found");

            const m = data.member;

            if (document.getElementById('pwd_id')) document.getElementById('pwd_id').value = m[0] || '';
            if (document.getElementById('first_name')) document.getElementById('first_name').value = m[1] || '';
            if (document.getElementById('middle_name')) document.getElementById('middle_name').value = m[2] || '';
            if (document.getElementById('last_name')) document.getElementById('last_name').value = m[3] || '';
            if (document.getElementById('suffix')) document.getElementById('suffix').value = m[4] || '';
            if (document.getElementById('birth_date')) document.getElementById('birth_date').value = m[5] || '';

            if (m[5] && m[5].includes('-')) {
                const parts = m[5].split('-');
                if (document.getElementById('birth_year')) document.getElementById('birth_year').value = parts[0] || '';
                if (document.getElementById('birth_month')) document.getElementById('birth_month').value = parts[1] || '';
                if (document.getElementById('birth_day')) document.getElementById('birth_day').value = parts[2] || '';
                if (window.calculateAge) window.calculateAge(m[5]);
            }
            if (document.getElementById('sex')) document.getElementById('sex').value = m[6] || '';
            if (document.getElementById('civil_status')) document.getElementById('civil_status').value = m[7] || '';
            if (document.getElementById('mobility_status')) document.getElementById('mobility_status').value = m[10] || '';
            if (document.getElementById('remarks_notes')) document.getElementById('remarks_notes').value = m[11] || '';
            if (document.getElementById('disability_context')) document.getElementById('disability_context').value = m[27] || '';
            if (document.getElementById('barangay')) document.getElementById('barangay').value = m[12] || '';
            if (document.getElementById('house_address')) document.getElementById('house_address').value = m[13] || '';
            if (document.getElementById('membership_status')) {
                const statusSelect = document.getElementById('membership_status');
                const currentStatus = m[15] || '';
                if (currentStatus && !Array.from(statusSelect.options).some(o => o.value === currentStatus)) {
                    const legacyOpt = document.createElement('option');
                    legacyOpt.value = currentStatus;
                    legacyOpt.textContent = `${currentStatus} (Legacy)`;
                    legacyOpt.dataset.legacy = 'true';
                    statusSelect.appendChild(legacyOpt);
                }
                statusSelect.value = currentStatus;
                statusSelect.dispatchEvent(new Event('change'));
            }
            if (document.getElementById('education')) document.getElementById('education').value = m[16] || '';
            if (document.getElementById('org_scope')) document.getElementById('org_scope').value = m[17] || '';
            if (document.getElementById('org_position')) document.getElementById('org_position').value = m[18] || '';
            if (document.getElementById('guardian_name')) document.getElementById('guardian_name').value = m[19] || '';
            if (document.getElementById('guardian_rel')) document.getElementById('guardian_rel').value = m[20] || '';
            if (document.getElementById('guardian_contact')) document.getElementById('guardian_contact').value = m[21] || '';
            if (document.getElementById('member_contact')) document.getElementById('member_contact').value = m[22] || '';
            if (document.getElementById('member_email')) document.getElementById('member_email').value = m[23] || '';
            if (document.getElementById('blood_type')) document.getElementById('blood_type').value = m[24] || '';
            if (document.getElementById('voter_status')) document.getElementById('voter_status').value = m[25] || '';
            if (document.getElementById('status_effective_date')) document.getElementById('status_effective_date').value = m[28] || '';

            if (document.getElementById('is_update')) document.getElementById('is_update').value = 'true';
            if (document.getElementById('original_id')) document.getElementById('original_id').value = m[0] || '';

            if (m[26]) {
                const photoPreview = document.getElementById('photo-preview');
                const nameDisplay = document.getElementById('photo-filename');
                const btnUpload = document.getElementById('btn-upload-photo');
                if (photoPreview) {
                    photoPreview.src = `/api/files/${m[26]}?t=${new Date().getTime()}`;
                }
                if (nameDisplay) {
                    nameDisplay.textContent = m[26] + " (Current)";
                }
                if (btnUpload) {
                    btnUpload.textContent = "Change Photo";
                }
                announceToScreenReader(`Current photo is visible: ${m[26]}`);
            } else {
                const photoPreview = document.getElementById('photo-preview');
                const nameDisplay = document.getElementById('photo-filename');
                const btnUpload = document.getElementById('btn-upload-photo');
                if (photoPreview) photoPreview.src = "/api/files/placeholder";
                if (nameDisplay) nameDisplay.textContent = "No file chosen";
                if (btnUpload) btnUpload.textContent = "Choose Photo";
            }

            if (m[9]) {
                const cats = m[9].split(',').map(s => s.trim());
                const container = document.getElementById('disability_cats_container');
                if (container) {
                    container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
                        cb.checked = cats.includes(cb.value);
                        cb.dispatchEvent(new Event('change'));
                    });
                }
            }
            if (m[14]) {
                const skills = m[14].split(',').map(s => s.trim());
                const container = document.getElementById('skills_container');
                if (container) {
                    container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
                        cb.checked = skills.includes(cb.value);
                        cb.dispatchEvent(new Event('change'));
                    });
                }
            }

            const submitBtn = form.querySelector('button[type="submit"]');
            if (submitBtn) {
                submitBtn.innerHTML = '<u>U</u>pdate Profile';
                submitBtn.setAttribute('accesskey', 'u');
                submitBtn.setAttribute('data-mode', 'edit');
                form.setAttribute('data-original-id', pwdId);
                submitBtn.classList.remove('btn-primary');
                submitBtn.classList.add('btn-secondary');
                submitBtn.style.backgroundColor = 'var(--color-success)';
                submitBtn.style.color = '#fff';
            }

            const cancelBtn = document.getElementById('btn-cancel');
            if (cancelBtn) {
                cancelBtn.innerHTML = '<u>C</u>ancel & Return (X)';
                cancelBtn.title = 'Cancel editing and return to Records (Alt+X)';
                cancelBtn.setAttribute('aria-label', 'Cancel editing and return to Records');
            }

            const formTitle = document.getElementById('form-title');
            if (formTitle) formTitle.textContent = `Edit Profile: ${m[1] || ''} ${m[3] || ''}`;

            const currentViewTitle = document.getElementById('current-view-title');
            if (currentViewTitle) currentViewTitle.textContent = 'Edit Member Profile';

            announceToScreenReader(`Editing profile for ${m.first_name || m[1] || ''} ${m.last_name || m[3] || ''}`);
            if (document.getElementById('first_name')) document.getElementById('first_name').focus();

        }, 300);

    } catch (e) {
        console.error(e);
        showToast("Error loading member data for edit.", 'error');
    }
}

// --- LIVE EXCEL BUILDER EXPORT LOGIC FOR RECORDS ---
const RECORDS_EXCEL_EXPORT_FIELDS = [
    { id: 'f_fn', key: '[1]', label: 'First Name', defaultCell: 'A4' },
    { id: 'f_ln', key: '[3]', label: 'Last Name', defaultCell: 'B4' },
    { id: 'f_mn', key: '[2]', label: 'Middle Name', defaultCell: 'C4' },
    { id: 'f_brgy', key: '[12]', label: 'Barangay', defaultCell: 'D4' },
    { id: 'f_loc', key: '[13]', label: 'Exact Location (Purok)', defaultCell: 'E4' },
    { id: 'f_contact', key: '[22]', label: 'Contact Number', defaultCell: 'F4' },
    { id: 'f_pwd', key: '[0]', label: 'PWD ID', defaultCell: 'G4' },
    { id: 'f_img', key: 'photo', label: 'Image', defaultCell: 'H4' },
    { id: 'f_status', key: '[15]', label: 'Status', defaultCell: '' },
    { id: 'f_dob', key: '[5]', label: 'Date of Birth', defaultCell: '' },
    { id: 'f_age', key: 'age', label: 'Age', defaultCell: '' },
    { id: 'f_sex', key: '[6]', label: 'Sex', defaultCell: '' },
    { id: 'f_civil', key: '[7]', label: 'Civil Status', defaultCell: '' },
    { id: 'f_disab', key: '[9]', label: 'Disabilities', defaultCell: '' },
    { id: 'f_guardian', key: '[19]', label: 'Guardian Name', defaultCell: '' },
    { id: 'f_skill', key: '[14]', label: 'Skill / Profession', defaultCell: '' }
];

window.renderRecordsExportFieldOptions = function () {
    const container = document.getElementById('export-records-builder-list');
    if (!container) return;

    container.innerHTML = RECORDS_EXCEL_EXPORT_FIELDS.map(f => {
        const isChecked = !!f.defaultCell;
        const cellValue = f.defaultCell || '';

        return `
        <div style="display: flex; align-items: center; gap: 12px; background: #fff; padding: 8px 12px; border: 1px solid #e2e8f0; border-radius: 6px;">
            <label style="display: flex; align-items: center; gap: 8px; flex: 1; cursor: pointer; margin: 0;">
                <input type="checkbox" id="chk_rec_${f.id}" class="export-records-field-cb" data-key="${f.key}" data-label="${f.label}" ${isChecked ? 'checked' : ''}>
                <span style="font-weight: 500; font-size: 0.9em; color: #334155;">${f.label}</span>
            </label>
            <div style="display: flex; align-items: center; gap: 6px;">
                <span style="font-size: 0.8em; color: #64748b;">Cell:</span>
                <input type="text" id="cell_rec_${f.id}" class="form-control export-records-cell-input" style="width: 70px; text-align: center; font-weight: bold; text-transform: uppercase;" value="${cellValue}" placeholder="e.g. A4" ${isChecked ? '' : 'disabled'}>
            </div>
        </div>
        `;
    }).join('');

    // Attach listeners
    document.querySelectorAll('.export-records-field-cb').forEach(cb => {
        cb.addEventListener('change', (e) => handleRecordsFieldCheckboxChange(e.target));
    });

    document.querySelectorAll('.export-records-cell-input').forEach(input => {
        input.addEventListener('input', (e) => handleRecordsCellInput(e.target));
        input.addEventListener('blur', () => updateRecordsLivePreview());
    });

    updateRecordsLivePreview();
};

function getNextExcelColumnRec(colStr) {
    if (!colStr) return 'A';
    let p = 1, result = 0;
    for (let i = colStr.length - 1; i >= 0; i--) {
        result += (colStr.charCodeAt(i) - 64) * p;
        p *= 26;
    }
    result++;
    let nextCol = "";
    while (result > 0) {
        let m = (result - 1) % 26;
        nextCol = String.fromCharCode(65 + m) + nextCol;
        result = Math.floor((result - m) / 26);
    }
    return nextCol;
}

function parseCellCoordinatesRec(cell) {
    const match = cell.toUpperCase().match(/^([A-Z]+)(\d+)$/);
    if (match) return { col: match[1], row: parseInt(match[2], 10) };
    return null;
}

function handleRecordsFieldCheckboxChange(cb) {
    const id = cb.id.replace('chk_rec_', '');
    const cellInput = document.getElementById(`cell_rec_${id}`);

    if (cb.checked) {
        cellInput.disabled = false;
        if (!cellInput.value) {
            const allChecked = Array.from(document.querySelectorAll('.export-records-field-cb:checked')).filter(c => c.id !== cb.id);
            if (allChecked.length > 0) {
                const lastCheckedId = allChecked[allChecked.length - 1].id.replace('chk_rec_', '');
                const lastCellVal = document.getElementById(`cell_rec_${lastCheckedId}`).value;
                const parsed = parseCellCoordinatesRec(lastCellVal);
                if (parsed) {
                    const nextCol = getNextExcelColumnRec(parsed.col);
                    cellInput.value = nextCol + parsed.row;
                }
            }
        }
        cellInput.focus();
    } else {
        cellInput.disabled = true;
    }
    updateRecordsLivePreview();
}

function handleRecordsCellInput(input) {
    let val = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    input.value = val;
    updateRecordsLivePreview();
}

function updateRecordsLivePreview() {
    const grid = document.getElementById('live-excel-records-preview');
    if (!grid) return;

    const msgEl = document.getElementById('export-records-validation-msg');
    const btnExport = document.getElementById('btn-confirm-records-export');

    grid.innerHTML = `
        <div style="background: #e2e8f0;"></div>
        <div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">A</div>
        <div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">B</div>
        <div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">C</div>
        <div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">D</div>
        <div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">E</div>
        <div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">F</div>
        <div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">G</div>
        <div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">H</div>
        <div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">I</div>
        <div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">J</div>
    `;

    const activeFields = [];
    const cellMap = new Map();
    const colMap = new Map();

    document.querySelectorAll('.export-records-field-cb:checked').forEach(cb => {
        const id = cb.id.replace('chk_rec_', '');
        const cell = document.getElementById(`cell_rec_${id}`).value;
        const parsed = parseCellCoordinatesRec(cell);
        if (parsed) {
            activeFields.push({ label: cb.dataset.label, col: parsed.col, row: parsed.row, raw: cell });
            cellMap.set(cell, (cellMap.get(cell) || 0) + 1);
            colMap.set(parsed.col, (colMap.get(parsed.col) || 0) + 1);
        }
    });

    let hasError = false;
    const allChecked = document.querySelectorAll('.export-records-field-cb:checked');
    if (activeFields.length < allChecked.length) {
        msgEl.textContent = "Some fields have invalid or missing coordinates.";
        msgEl.style.color = "var(--color-danger)";
        hasError = true;
    } else if (Array.from(cellMap.values()).some(count => count > 1)) {
        msgEl.textContent = "CRITICAL: Multiple fields are mapped to the same cell!";
        msgEl.style.color = "var(--color-danger)";
        hasError = true;
    } else if (Array.from(colMap.values()).some(count => count > 1)) {
        msgEl.textContent = "Warning: Multiple fields share the same column.";
        msgEl.style.color = "var(--color-warning)";
    } else {
        msgEl.textContent = "Mapping looks good!";
        msgEl.style.color = "var(--color-success)";
    }

    btnExport.disabled = hasError || activeFields.length === 0;

    let maxRow = 1;
    let maxColCode = 10;

    activeFields.forEach(f => {
        if (f.row > maxRow) maxRow = f.row;
        let p = 1, code = 0;
        for (let i = f.col.length - 1; i >= 0; i--) {
            code += (f.col.charCodeAt(i) - 64) * p;
            p *= 26;
        }
        if (code > maxColCode) maxColCode = Math.min(code, 26);
    });

    const displayMaxRow = Math.max(10, maxRow + 5);

    if (maxColCode > 10) {
        grid.style.gridTemplateColumns = `40px repeat(${maxColCode}, minmax(60px, 1fr))`;
        grid.innerHTML = '<div style="background: #e2e8f0;"></div>';
        for (let c = 1; c <= maxColCode; c++) {
            let nextCol = "", result = c;
            while (result > 0) {
                let m = (result - 1) % 26;
                nextCol = String.fromCharCode(65 + m) + nextCol;
                result = Math.floor((result - m) / 26);
            }
            grid.innerHTML += `<div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">${nextCol}</div>`;
        }
    }

    const gridCells = new Map();
    activeFields.forEach(f => {
        gridCells.set(`${f.col}${f.row}`, `<div style="background: #e0f2fe; color: #0369a1; padding: 4px; font-weight: bold; font-size: 0.75em; word-break: break-word; text-align: center; border-radius: 4px; line-height: 1.2;">${f.label}</div>`);
        gridCells.set(`${f.col}${f.row + 1}`, `<div style="color: #64748b; text-align: center; font-size: 0.8em; margin-top: 4px;">...</div>`);
        gridCells.set(`${f.col}${f.row + 2}`, `<div style="color: #64748b; text-align: center; font-size: 0.8em;">...</div>`);
    });

    for (let r = 1; r <= displayMaxRow; r++) {
        grid.innerHTML += `<div style="background: #e2e8f0; text-align: center; font-weight: bold; padding: 4px;">${r}</div>`;
        for (let c = 1; c <= maxColCode; c++) {
            let nextCol = "", result = c;
            while (result > 0) {
                let m = (result - 1) % 26;
                nextCol = String.fromCharCode(65 + m) + nextCol;
                result = Math.floor((result - m) / 26);
            }
            grid.innerHTML += `<div style="background: #fff; border: 1px dotted #e2e8f0; min-height: 28px; padding: 2px;">${gridCells.get(`${nextCol}${r}`) || ''}</div>`;
        }
    }
}
