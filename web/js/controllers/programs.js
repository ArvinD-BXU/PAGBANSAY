import { AppState } from '../core/state.js';
import { announceToScreenReader, populateSelect, renderChunked, debounce, setListBusy } from '../utils/helpers.js';
import { showToast } from '../components/ui.js';

window.loadSessionsForProgram = async (pid, progName = "Program") => {
    // Clear attendees lane conceptually when a new program is clicked
    document.getElementById('attendees-list').innerHTML = '';

    // Fetch Sessions (Activity Entries)
    try {
        const sessionData = await ApiClient.get(`/programs/${pid}/sessions`);
        const sessionList = document.getElementById('sessions-list');

        if (!sessionData.sessions || sessionData.sessions.length === 0) {
            sessionList.innerHTML = '<div style="padding: 1rem; text-align: center; color: #64748b;">No schedule found</div>';
            announceToScreenReader(`${progName} Sessions list opened. No sessions found.`);
            return;
        }

        // Sort: nearest to today goes first (both past and future)
        const todayMs = Date.now();
        sessionData.sessions.sort((a, b) => {
            const dA = Math.abs(new Date(a.session_date || a[1]).getTime() - todayMs);
            const dB = Math.abs(new Date(b.session_date || b[1]).getTime() - todayMs);
            return dA - dB;
        });

        sessionList.innerHTML = sessionData.sessions.map((s, index) => {
            // Backend returns (id, date, desc, duration, created, title, encoded_by, att_count, location)
            const dateStr = s.session_date || s[1];
            const title = s.title || s[5] || s.description || s[2] || "Activity Entry";
            const attCount = s.att_count !== undefined ? s.att_count : (s[7] || 0);

            // Parse date for Weekday Color mapping and human readability
            const jsDate = new Date(dateStr);
            const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
            const dayName = days[jsDate.getDay()];
            const humanDate = jsDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

            // Nearness indicator
            const diffDays = Math.round((jsDate.getTime() - todayMs) / 86400000);
            let nearBadge = '';
            if (diffDays === 0) nearBadge = '<span style="font-size:0.75em; background:#dcfce7; color:#15803d; border-radius:4px; padding:1px 6px; margin-left: 6px;">Today</span>';
            else if (diffDays > 0 && diffDays <= 7) nearBadge = `<span style="font-size:0.75em; background:#dbeafe; color:#1d4ed8; border-radius:4px; padding:1px 6px; margin-left: 6px;">In ${diffDays}d</span>`;
            else if (diffDays < 0 && diffDays >= -7) nearBadge = `<span style="font-size:0.75em; background:#fef3c7; color:#92400e; border-radius:4px; padding:1px 6px; margin-left: 6px;">${Math.abs(diffDays)}d ago</span>`;

            return `
                <button class="list-item session-item folder-card day-${dayName}" role="option" tabindex="0" data-id="${s.session_id || s[0]}" data-year="${jsDate.getFullYear()}" aria-label="${title} on ${humanDate}, ${jsDate.getFullYear()}. ${attCount} attendees.">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                        <div class="flex-1-min-0" style="display: flex; align-items: center; gap: 8px;">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: #64748b; flex-shrink: 0;"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                            <div class="ellipsis-text" style="font-weight: 600; color: #1e293b; margin-bottom: 2px;">${humanDate}${nearBadge}</div>
                        </div>
                        <div class="btn-kebab flex-shrink-0" aria-haspopup="menu" aria-label="Options for ${title}" title="Options for ${title}" tabindex="0" style="padding: 0 8px; font-weight: bold; font-size: 1.2rem; cursor: pointer; color: #64748b; border-radius: 4px;">⋮</div>
                    </div>
                    <div class="ellipsis-text" style="font-size: 0.9em; color: #475569; margin-bottom: 6px; padding-left: 24px;">${title}</div>
                    <div style="font-size: 0.8em; color: #64748b; margin-top: auto; border-top: 1px dotted #cbd5e1; padding-top: 4px;">
                        <strong>${attCount}</strong> Attendees Recorded
                    </div>
                    <div class="sr-only">Press Space to view attendees, or Shift+F10 for options.</div>
                </button>
            `;
        }).join('');

        // Bind clicks to sessions to load attendees
        bindSessionClicks();

        announceToScreenReader(`${progName} Sessions list opened. ${sessionData.sessions.length} session${sessionData.sessions.length === 1 ? '' : 's'} found.`);

        // Populate Year Filter
        const yearFilter = document.getElementById('filter-session-year');
        if (yearFilter) {
            const uniqueYears = [...new Set(sessionData.sessions.map(s => new Date(s.session_date || s[1]).getFullYear()))].sort((a, b) => b - a);
            yearFilter.innerHTML = '<option value="all">All Years</option>' + uniqueYears.map(y => `<option value="${y}">${y}</option>`).join('');

            const newFilter = yearFilter.cloneNode(true);
            yearFilter.parentNode.replaceChild(newFilter, yearFilter);
            newFilter.addEventListener('change', (e) => {
                const selectedYear = e.target.value;
                let count = 0;
                document.querySelectorAll('.session-item').forEach(item => {
                    const itemYear = item.dataset.year;
                    if (selectedYear === 'all' || itemYear === selectedYear) {
                        item.style.display = '';
                        count++;
                    } else {
                        item.style.display = 'none';
                    }
                });
                announceToScreenReader(`Showing ${count} activity entries.`);
            });
        }

    } catch (err) {
        console.error("Failed to load sessions", err);
    }
};

export async function initProgramsController() {
    try {
        const btnNewProg = document.getElementById('btn-new-program');
        if (btnNewProg) {
            // Remove old listener if re-initialized
            const newBtn = btnNewProg.cloneNode(true);
            btnNewProg.parentNode.replaceChild(newBtn, btnNewProg);
            newBtn.addEventListener('click', () => {
                document.getElementById('form-new-program').reset();
                document.getElementById('modal-new-program').showModal();
                announceToScreenReader("Create Program form opened");
            });
        }

        const formNewProg = document.getElementById('form-new-program');
        if (formNewProg) {
            const newForm = formNewProg.cloneNode(true);
            formNewProg.parentNode.replaceChild(newForm, formNewProg);
            newForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const payload = {
                    name: document.getElementById('prog_name').value,
                    category: document.getElementById('prog_category').value || 'General',
                    participant_label: document.getElementById('prog_label').value || 'Member',
                    purpose: document.getElementById('prog_purpose').value,
                    funding: document.getElementById('prog_funding').value,
                    initiators: document.getElementById('prog_initiators').value,
                    organizers: document.getElementById('prog_organizers').value,
                    remarks: document.getElementById('prog_remarks').value,
                    skin: document.getElementById('prog_skin').value,
                    start_date: new Date().toISOString().split('T')[0],
                    end_date: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0],
                    location: 'TBA'
                };
                try {
                    const res = await fetch('/api/programs', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    });
                    if (res.ok) {
                        announceToScreenReader("Program successfully created.");
                        document.getElementById('modal-new-program').close();
                        initProgramsController(); // Reload the whole list
                    } else {
                        const err = await res.json();
                        showToast("Creation failed: " + err.detail, 'error');
                    }
                } catch (err) {
                    console.error(err);
                    showToast("Network error creating program.", 'error');
                }
            });
        }

        const data = await ApiClient.get('/programs');
        const list = document.getElementById('programs-list');
        if (!list) return;

        if (!data.programs || data.programs.length === 0) {
            list.innerHTML = '<div style="padding: 1rem; text-align: center; color: #64748b;">No programs found</div>';
            return;
        }

        list.innerHTML = data.programs.map(p => {
            // Backend: 0=id, 1=name, 2=skin, 3=last_activity
            const cleanSkin = (p[2] || p.skin || 'slate').replace(/\s+/g, '').toLowerCase();
            const skinClass = `skin-${cleanSkin}`;
            // If p.participant_label exists, use it, else default Member
            const type = p.participant_label || 'Member';

            return `
                <button class="list-item program-item envelope-card ${skinClass}" role="option" tabindex="0" data-id="${p.program_id || p[0]}">
                    <div class="envelope-card-shadow"></div>
                    <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; min-width: 0;">
                        <div style="flex: 1 1 auto; text-align: left; overflow: hidden; padding-right: 8px; min-width: 0;">
                            <div class="program-title ellipsis-text" style="font-weight: 600; font-size: 1.05rem; color: #0f172a; margin-bottom: 4px; z-index: 10; position: relative;">${p.name || p[1]}</div>
                            <div style="font-size: 0.85em; color: #475569; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px; z-index: 10; position: relative;">
                                <span>👥 ${type}s</span>
                                ${p[3] ? `<span>📅 Last Active: ${p[3]}</span>` : '<span style="opacity: 0.6;">(New)</span>'}
                            </div>
                        </div>
                        <div class="btn-kebab prog-kebab flex-shrink-0" aria-haspopup="menu" aria-label="Options for ${p.name || p[1]}" title="Options for ${p.name || p[1]}" tabindex="0" style="padding: 0 8px; font-weight: bold; font-size: 1.2rem; cursor: pointer; color: #64748b; border-radius: 4px; z-index: 10; position: relative;">⋮</div>
                    </div>
                    <div class="sr-only">Press Space to select, Enter to view bio, or Shift+F10 for options.</div>
                </button>
            `;
        }).join('');

        // --- Search Combo Box (Debounced) ---
        const searchInput = document.getElementById('prog-search');
        if (searchInput) {
            searchInput.addEventListener('input', debounce((e) => {
                const term = e.target.value.toLowerCase();
                let count = 0;
                document.querySelectorAll('.program-item').forEach(item => {
                    const txt = item.textContent.toLowerCase();
                    if (txt.includes(term)) {
                        item.style.display = '';
                        count++;
                    } else {
                        item.style.display = 'none';
                    }
                });
                announceToScreenReader(`Found ${count} programs matching ${term}`);
            }, 250));
        }


        // Add Event Listeners for program selection and 3D tilt effect
        document.querySelectorAll('.program-item').forEach(item => {
            item.addEventListener('mousemove', (e) => {
                const r = item.getBoundingClientRect();
                const rx = ((e.clientY - r.top) / r.height - 0.5) * -8;
                const ry = ((e.clientX - r.left) / r.width - 0.5) * 8;
                item.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px)`;
            });
            item.addEventListener('mouseleave', () => {
                item.style.transform = '';
            });

            item.addEventListener('click', async (e) => {
                const btnNewSession = document.getElementById('btn-new-session');
                if (btnNewSession) btnNewSession.removeAttribute('disabled');

                document.querySelectorAll('.program-item').forEach(i => i.setAttribute('aria-selected', 'false'));
                e.currentTarget.setAttribute('aria-selected', 'true');

                const pid = e.currentTarget.getAttribute('data-id');
                AppState.activeProgramId = pid;

                const progName = e.currentTarget.querySelector('.program-title')?.textContent || 'Program';
                announceToScreenReader(`Selected program ${progName}, loading sessions`);

                await window.loadSessionsForProgram(pid, progName);
            });

            // New Session Context Menu Action
            const btnCtxNewSession = document.getElementById('btn-ctx-prog-new-session');
            if (btnCtxNewSession) {
                const newBtn = btnCtxNewSession.cloneNode(true);
                btnCtxNewSession.parentNode.replaceChild(newBtn, btnCtxNewSession);
                newBtn.addEventListener('click', () => {
                    const pid = document.getElementById('ctx-program-id').value;
                    document.getElementById('modal-program-menu').close();

                    document.getElementById('session_program_id').value = pid;
                    document.getElementById('session_title').value = '';
                    const now = new Date();
                    document.getElementById('session_date_month').value = String(now.getMonth() + 1).padStart(2, '0');
                    document.getElementById('session_date_day').value = String(now.getDate()).padStart(2, '0');
                    document.getElementById('session_date_year').value = String(now.getFullYear());
                    document.getElementById('session_location').value = '';
                    document.getElementById('session_remarks').value = '';

                    document.getElementById('modal-new-session').showModal();
                });
            }

            // Lane 2 +Sched Button
            const btnNewSession = document.getElementById('btn-new-session');
            if (btnNewSession) {
                const newBtn = btnNewSession.cloneNode(true);
                btnNewSession.parentNode.replaceChild(newBtn, btnNewSession);
                newBtn.addEventListener('click', () => {
                    const selectedProg = document.querySelector('.program-item[aria-selected="true"]');
                    if (!selectedProg) return;

                    document.getElementById('session_program_id').value = selectedProg.getAttribute('data-id');
                    document.getElementById('session_title').value = '';
                    const now = new Date();
                    document.getElementById('session_date_month').value = String(now.getMonth() + 1).padStart(2, '0');
                    document.getElementById('session_date_day').value = String(now.getDate()).padStart(2, '0');
                    document.getElementById('session_date_year').value = String(now.getFullYear());
                    document.getElementById('session_location').value = '';
                    document.getElementById('session_remarks').value = '';

                    document.getElementById('modal-new-session').showModal();
                });
            }

            // New Session Form Submission
            const formNewSession = document.getElementById('form-new-session');
            if (formNewSession) {
                const newForm = formNewSession.cloneNode(true);
                formNewSession.parentNode.replaceChild(newForm, formNewSession);
                newForm.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const pid = document.getElementById('session_program_id').value;
                    const m = document.getElementById('session_date_month').value;
                    const d = document.getElementById('session_date_day').value;
                    const y = document.getElementById('session_date_year').value;
                    const payload = {
                        title: document.getElementById('session_title').value,
                        date_str: `${y}-${m}-${d}`,
                        location: document.getElementById('session_location').value,
                        desc: document.getElementById('session_remarks').value || "Activity Entry",
                        encoded_by: "System UI"
                    };

                    try {
                        let res;
                        if (pid.startsWith('edit:')) {
                            const sidToEdit = pid.split(':')[1];
                            res = await fetch(`/api/programs/sessions/${sidToEdit}`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(payload)
                            });
                        } else {
                            res = await fetch(`/api/programs/${pid}/sessions`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(payload)
                            });
                        }

                        if (res.ok) {
                            const resData = await res.json();
                            announceToScreenReader("Activity scheduled/updated successfully.");

                            // If duplicating with copy-attendees checked, copy participants
                            const dupFromSid = document.getElementById('duplicate_from_sid').value;
                            const copyCheckbox = document.getElementById('duplicate_copy_attendees');
                            if (dupFromSid && copyCheckbox && copyCheckbox.checked && !pid.startsWith('edit:')) {
                                try {
                                    const attRes = await fetch(`/api/programs/sessions/${dupFromSid}/attendances`);
                                    if (attRes.ok) {
                                        const attData = await attRes.json();
                                        const pwdIds = attData.attendances.map(a => a[0]);
                                        if (pwdIds.length > 0) {
                                            const newSid = resData.session_id;
                                            await fetch(`/api/programs/sessions/${newSid}/attendances/batch`, {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ pwd_ids: pwdIds })
                                            });
                                            announceToScreenReader(`Copied ${pwdIds.length} participants to the new activity.`);
                                        }
                                    }
                                } catch (e) { console.error('Failed to copy attendees:', e); }
                            }

                            document.getElementById('modal-new-session').close();

                            // Reset state
                            document.getElementById('session_program_id').value = '';
                            document.getElementById('modal-session-title').textContent = 'Schedule New Activity';
                            document.getElementById('btn-save-session').textContent = 'Save Activity';
                            document.getElementById('duplicate_from_sid').value = '';
                            document.getElementById('duplicate-copy-attendees-wrapper').style.display = 'none';

                            // Refresh programs to trigger sorting, then re-select
                            const activePid = document.querySelector('.program-item[aria-selected="true"]')?.getAttribute('data-id');
                            await initProgramsController();
                            if (activePid) {
                                const newProgBtn = document.querySelector(`.program-item[data-id="${activePid}"]`);
                                if (newProgBtn) newProgBtn.click();
                            }
                        } else {
                            const err = await res.json();
                            let errMsg = err.detail || 'Failed';
                            if (Array.isArray(err.detail)) {
                                errMsg = err.detail.map(d => d.msg).join(', ');
                            }
                            showToast("Action failed: " + errMsg, 'error');
                        }
                    } catch (err) {
                        console.error(err);
                        showToast("Network error: " + err.message, 'error');
                    }
                });
            }

            const openProgCtx = (e) => {
                e.preventDefault();
                e.stopPropagation();
                const pid = item.getAttribute('data-id');
                document.getElementById('ctx-program-id').value = pid;
                document.getElementById('modal-program-menu').showModal();
                announceToScreenReader(`Program Options Menu opened for ${item.querySelector('.program-title') ? item.querySelector('.program-title').textContent : 'program'}. Use Tab to navigate options.`);
            };

            item.addEventListener('contextmenu', openProgCtx);

            item.addEventListener('dblclick', (e) => {
                e.preventDefault();
                document.getElementById('ctx-program-id').value = item.getAttribute('data-id');
                const btnBio = document.getElementById('btn-ctx-prog-bio');
                if (btnBio) btnBio.click();
            });

            item.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    document.getElementById('ctx-program-id').value = item.getAttribute('data-id');
                    const btnBio = document.getElementById('btn-ctx-prog-bio');
                    if (btnBio) btnBio.click();
                } else if (e.key === ' ') {
                    e.preventDefault();
                    item.click();
                }
                if (e.shiftKey && e.key === 'F10') {
                    openProgCtx(e);
                }
            });

            const kebab = item.querySelector('.prog-kebab');
            if (kebab) {
                kebab.addEventListener('click', openProgCtx);
                kebab.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openProgCtx(e);
                    }
                });
            }
        });

        // Setup generic modal closing
        document.querySelectorAll('.modal-close').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const dialog = e.target.closest('dialog');
                if (dialog) {
                    dialog.close();
                    if (dialog.id === 'modal-session-menu') {
                        const sid = document.getElementById('ctx-session-id').value;
                        if (sid) {
                            const originBtn = document.querySelector(`.session-item[data-id="${sid}"]`);
                            if (originBtn) setTimeout(() => originBtn.focus(), 10);
                        }
                    } else if (dialog.id === 'modal-program-menu') {
                        const pid = document.getElementById('ctx-program-id').value;
                        if (pid) {
                            const originBtn = document.querySelector(`.program-item[data-id="${pid}"]`);
                            if (originBtn) setTimeout(() => originBtn.focus(), 10);
                        }
                    }
                }
            });
        });

        // 1. View Bio
        const btnProgBio = document.getElementById('btn-ctx-prog-bio');
        if (btnProgBio) {
            btnProgBio.addEventListener('click', async () => {
                document.getElementById('modal-program-menu').close();
                const pid = document.getElementById('ctx-program-id').value;
                try {
                    const res = await ApiClient.get(`/programs/${pid}`);
                    if (!res.program) return;
                    const p = res.program;
                    document.getElementById('bio-name').textContent = p.name || p[1] || '';
                    document.getElementById('bio-category').textContent = p.category || p[4] || 'General';
                    document.getElementById('bio-label').textContent = p.participant_label || p[8] || 'Members';
                    document.getElementById('bio-funding').textContent = p.funding || p[10] || 'N/A';
                    document.getElementById('bio-purpose').textContent = p.purpose || p[9] || 'No purpose listed.';
                    document.getElementById('bio-initiators').textContent = p.initiators || p[11] || 'None';
                    document.getElementById('bio-organizers').textContent = p.organizers || p[12] || 'None';
                    document.getElementById('bio-remarks').textContent = p.remarks || p[6] || '';

                    const skin = p.skin || p[13] || 'Slate';
                    const cleanSkin = skin.replace(/\s+/g, '').toLowerCase();
                    const swatch = document.getElementById('bio-skin-swatch');
                    swatch.className = `envelope-card skin-${cleanSkin}`;

                    document.getElementById('modal-program-bio').showModal();
                    announceToScreenReader(`Viewing Program Bio for ${p.name || p[1]}`);
                } catch (err) {
                    console.error("Failed to load bio", err);
                    showToast("Failed to load program details.", 'error');
                }
            });
        }

        // 2. Print Bio
        const printBio = async (pid) => {
            try {
                const res = await ApiClient.get(`/programs/${pid}`);
                if (!res.program) return;
                const p = res.program;
                const htmlContent = `
                    <html>
                    <head><title>Print - ${p.name || p[1]}</title>
                    <style>
                        body { font-family: 'Public Sans', Arial, sans-serif; line-height: 1.6; padding: 40px; color: #2A2622; }
                        h1 { color: #0B2E33; border-bottom: 2px solid #146C6C; padding-bottom: 10px; }
                        h3 { color: #0B2E33; margin-top: 30px; }
                        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                        th, td { padding: 10px; border: 1px solid #E4E0D8; text-align: left; }
                        th { background-color: #F6F4EF; width: 30%; }
                        .footer { margin-top: 50px; font-size: 0.8em; color: #64748b; text-align: center; }
                    </style>
                    </head>
                    <body>
                        <h1>Program Bio: ${p.name || p[1]}</h1>
                        <table>
                            <tr><th>Category</th><td>${p.category || p[4] || 'N/A'}</td></tr>
                            <tr><th>Participant Type</th><td>${p.participant_label || p[8] || 'Member'}</td></tr>
                            <tr><th>Funding Source</th><td>${p.funding || p[10] || 'N/A'}</td></tr>
                            <tr><th>Initiators</th><td>${p.initiators || p[11] || 'N/A'}</td></tr>
                            <tr><th>Organizers</th><td>${p.organizers || p[12] || 'N/A'}</td></tr>
                        </table>
                        <h3>Purpose / Description</h3>
                        <p>${p.purpose || p[9] || 'No purpose documented.'}</p>
                        <h3>Remarks</h3>
                        <p><i>${p.remarks || p[6] || 'None.'}</i></p>
                        <div class="footer">Printed on ${new Date().toLocaleString()}</div>
                    </body>
                    </html>
                `;

                const printFrame = document.getElementById('print-frame');
                printFrame.contentDocument.open();
                printFrame.contentDocument.write(htmlContent);
                printFrame.contentDocument.close();
                printFrame.contentWindow.focus();
                printFrame.contentWindow.print();
                announceToScreenReader("Opened print dialog for program bio.");
            } catch (err) {
                console.error("Print failed", err);
                showToast("Failed to prepare document for printing.", 'error');
            }
        };

        const btnProgPrint = document.getElementById('btn-ctx-prog-print');
        if (btnProgPrint) {
            btnProgPrint.addEventListener('click', () => {
                document.getElementById('modal-program-menu').close();
                const pid = document.getElementById('ctx-program-id').value;
                printBio(pid);
            });
        }

        const btnBioPrint = document.getElementById('btn-bio-print');
        if (btnBioPrint) {
            btnBioPrint.addEventListener('click', () => {
                const pid = document.getElementById('ctx-program-id').value;
                printBio(pid);
            });
        }

        // 3. Edit Program
        const btnProgEdit = document.getElementById('btn-ctx-prog-edit');
        if (btnProgEdit) {
            btnProgEdit.addEventListener('click', async () => {
                document.getElementById('modal-program-menu').close();
                const pid = document.getElementById('ctx-program-id').value;
                try {
                    const res = await ApiClient.get(`/programs/${pid}`);
                    if (!res.program) return;
                    const p = res.program;
                    document.getElementById('edit_prog_id').value = pid;
                    document.getElementById('edit_prog_name').value = p.name || p[1] || '';
                    document.getElementById('edit_prog_category').value = p.category || p[4] || '';
                    document.getElementById('edit_prog_label').value = p.participant_label || p[8] || 'Member';
                    document.getElementById('edit_prog_purpose').value = p.purpose || p[9] || '';
                    document.getElementById('edit_prog_funding').value = p.funding || p[10] || '';
                    document.getElementById('edit_prog_initiators').value = p.initiators || p[11] || '';
                    document.getElementById('edit_prog_organizers').value = p.organizers || p[12] || '';
                    document.getElementById('edit_prog_remarks').value = p.remarks || p[6] || '';
                    const skin = p.skin || p[13] || 'Slate';
                    document.getElementById('edit_prog_skin').value = skin;

                    document.getElementById('modal-edit-program').showModal();
                    announceToScreenReader(`Edit Program form opened for ${p.name || p[1]}`);
                } catch (err) {
                    console.error(err);
                    showToast("Failed to load program for editing.", 'error');
                }
            });
        }

        const formEditProg = document.getElementById('form-edit-program');
        if (formEditProg) {
            const newForm = formEditProg.cloneNode(true);
            formEditProg.parentNode.replaceChild(newForm, formEditProg);
            newForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const pid = document.getElementById('edit_prog_id').value;
                const payload = {
                    name: document.getElementById('edit_prog_name').value,
                    category: document.getElementById('edit_prog_category').value,
                    participant_label: document.getElementById('edit_prog_label').value,
                    purpose: document.getElementById('edit_prog_purpose').value,
                    funding: document.getElementById('edit_prog_funding').value,
                    initiators: document.getElementById('edit_prog_initiators').value,
                    organizers: document.getElementById('edit_prog_organizers').value,
                    remarks: document.getElementById('edit_prog_remarks').value,
                    skin: document.getElementById('edit_prog_skin').value
                };
                try {
                    const res = await fetch(`/api/programs/${pid}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    });
                    if (res.ok) {
                        announceToScreenReader("Program successfully updated.");
                        document.getElementById('modal-edit-program').close();
                        initProgramsController();
                    } else {
                        const err = await res.json();
                        showToast("Update failed: " + err.detail, 'error');
                    }
                } catch (err) {
                    console.error(err);
                    showToast("Network error updating program.", 'error');
                }
            });
        }

        // Void Session Handlers
        const btnVoid = document.getElementById('btn-ctx-void');
        if (btnVoid) {
            const newBtnVoid = btnVoid.cloneNode(true);
            btnVoid.parentNode.replaceChild(newBtnVoid, btnVoid);
            newBtnVoid.addEventListener('click', () => {
                document.getElementById('modal-session-menu').close();
                const voidModal = document.getElementById('modal-void-reason');
                document.getElementById('void_rsn').value = '';
                voidModal.showModal();
            });
        }

        // --- Batch Entry ---
        const btnBatchEntry = document.getElementById('btn-batch-entry');
        const modalBatchEntry = document.getElementById('modal-batch-entry');
        if (btnBatchEntry && modalBatchEntry) {
            const newBtn = btnBatchEntry.cloneNode(true);
            btnBatchEntry.parentNode.replaceChild(newBtn, btnBatchEntry);
            newBtn.addEventListener('click', async () => {
                if (!AppState.activeProgramId) {
                    showToast('Please select a program first.', 'error');
                    return;
                }
                document.getElementById('batch_program_id').value = AppState.activeProgramId;
                modalBatchEntry.dataset.existingSessionId = "";
                const detailsPanel = document.getElementById('batch-session-details-panel');
                if (detailsPanel) detailsPanel.style.display = 'block';
                const tb = document.getElementById('batch_title');
                if (tb) { tb.disabled = false; tb.value = ""; tb.setAttribute('required', 'true'); }
                const td = document.getElementById('batch_date');
                if (td) { td.disabled = false; td.value = ""; td.setAttribute('required', 'true'); }

                const brgySelect = document.getElementById('batch_filter_brgy');
                if (brgySelect.options.length <= 1) {
                    try {
                        const constants = await ApiClient.get('/constants');
                        populateSelect('batch_filter_brgy', constants.barangays, '- All Barangays -');
                        populateSelect('batch_filter_civil', constants.civil_status, '- Civil Status -');
                        populateSelect('batch_filter_voter', constants.voter_status, '- Voter Status -');
                        populateSelect('batch_filter_disability', constants.disabilities, '- Primary Disability -');
                        populateSelect('batch_filter_education', constants.education, '- Education -');
                        populateSelect('batch_filter_skill', constants.skills, '- Skill -');
                    } catch (e) { }
                }

                document.getElementById('batch-members-list').innerHTML = `<li style="padding: 12px; text-align: center; color: #64748b; list-style:none;">Click 'Load' to fetch members</li>`;
                document.getElementById('batch_duration').value = '1 day';
                const sdAll = document.getElementById('batch-select-all');
                if (sdAll) sdAll.checked = false;

                modalBatchEntry.showModal();
            });
        }

        const formBatch = document.getElementById('form-batch-entry');
        if (formBatch) {
            const newFormBatch = formBatch.cloneNode(true);
            formBatch.parentNode.replaceChild(newFormBatch, formBatch);

            const btnToggleAdv = document.getElementById('btn-toggle-adv-filters');
            if (btnToggleAdv) {
                btnToggleAdv.addEventListener('click', () => {
                    const panel = document.getElementById('adv-batch-filters');
                    if (panel.style.display === 'none') {
                        panel.style.display = 'grid';
                        btnToggleAdv.textContent = 'Hide Advanced Filters ⚙️';
                    } else {
                        panel.style.display = 'none';
                        btnToggleAdv.textContent = 'Show Advanced Filters ⚙️';
                    }
                });
            }

            const btnLoadMembers = document.getElementById('btn-batch-load-members');
            if (btnLoadMembers) {
                btnLoadMembers.addEventListener('click', async () => {
                    const text = document.getElementById('batch_filter_text').value;
                    const brgy = document.getElementById('batch_filter_brgy').value;
                    const status = document.getElementById('batch_filter_status').value;
                    const civil = document.getElementById('batch_filter_civil').value;
                    const sex = document.getElementById('batch_filter_sex').value;
                    const voter = document.getElementById('batch_filter_voter').value;
                    const disability = document.getElementById('batch_filter_disability').value;
                    const education = document.getElementById('batch_filter_education').value;
                    const skill = document.getElementById('batch_filter_skill').value;

                    const params = new URLSearchParams();
                    if (text) params.append('filter_text', text);
                    if (status === 'active') params.append('active_only', 'true');
                    else params.append('active_only', 'false');

                    if (brgy && brgy !== '- All Barangays -') params.append('filter_barangay', brgy);
                    if (civil && civil !== '- ALL -') params.append('filter_civil', civil);
                    if (sex && sex !== '- ALL -') params.append('filter_gender', sex);
                    if (voter && voter !== '- ALL -') params.append('filter_voter', voter);
                    if (disability && disability !== '- ALL -') params.append('filter_disability', disability);
                    if (education && education !== '- ALL -') params.append('filter_education', education);
                    if (skill && skill !== '- ALL -') params.append('filter_skill', skill);

                    try {
                        const res = await fetch(`/api/members?${params.toString()}`);
                        const data = await res.json();
                        const tbody = document.getElementById('batch-members-list');

                        if (!data.members || data.members.length === 0) {
                            tbody.innerHTML = `<li style="padding: 12px; text-align: center; color: #64748b; list-style:none;">No members match filters.</li>`;
                            setListBusy(tbody, false);
                            return;
                        }

                        // --- PROGRESSIVE RENDERING FOR BATCH MEMBERS ---
                        setListBusy(tbody, true);

                        const htmlItems = data.members.map(m => `
                            <li tabindex="0" role="option" aria-selected="false" class="batch-member-row list-item"
                                data-value="${m[0]}"
                                style="display: flex; align-items: center; justify-content: space-between; gap: 12px; outline: none;"
                                aria-label="${m[1]} ${m[3]}, Role: ${m[12] || m[11] || 'None'}">
                                <div style="flex: 1; display:flex; align-items:center; gap:8px;">
                                    <span class="custom-checkbox" aria-hidden="true" style="display:inline-block; width:18px; height:18px; border:2px solid var(--color-label-gray); border-radius:4px; background:#fff; text-align:center; line-height:14px; font-size:14px; font-weight:bold;"></span>
                                    <div style="font-weight: 500;">${m[1]} ${m[3]}</div>
                                    <div style="color: #64748b; font-size: 0.85em; margin-left:8px;">(ID: ${m[0]})</div>
                                </div>
                                <div style="color: #64748b; font-size: 0.85em;">${m[12] || m[11] || ''}</div>
                            </li>
                        `);

                        const toggleOption = (row) => {
                            const isSelected = row.getAttribute('aria-selected') === 'true';
                            row.setAttribute('aria-selected', !isSelected);
                            const cbBox = row.querySelector('.custom-checkbox');
                            if (!isSelected) {
                                cbBox.innerHTML = '✓';
                                cbBox.style.background = 'var(--color-primary)';
                                cbBox.style.color = 'white';
                                cbBox.style.borderColor = 'var(--color-primary)';
                            } else {
                                cbBox.innerHTML = '';
                                cbBox.style.background = '#fff';
                                cbBox.style.borderColor = 'var(--color-label-gray)';
                            }
                        };

                        renderChunked(tbody, htmlItems, 80, () => {
                            setListBusy(tbody, false);
                            announceToScreenReader(`Loaded ${data.members.length} members.`);
                        });

                        // --- EVENT DELEGATION for batch members (single handler) ---
                        if (!tbody._batchDelegated) {
                            tbody._batchDelegated = true;

                            tbody.addEventListener('click', (e) => {
                                const row = e.target.closest('.batch-member-row');
                                if (row) toggleOption(row);
                            });

                            tbody.addEventListener('keydown', (e) => {
                                const row = e.target.closest('.batch-member-row');
                                if (!row) return;

                                if (e.key === ' ' || e.key === 'Enter') {
                                    e.preventDefault();
                                    toggleOption(row);
                                } else if (e.key === 'ArrowDown') {
                                    e.preventDefault();
                                    const next = row.nextElementSibling;
                                    if (next && next.classList.contains('batch-member-row')) next.focus();
                                } else if (e.key === 'ArrowUp') {
                                    e.preventDefault();
                                    const prev = row.previousElementSibling;
                                    if (prev && prev.classList.contains('batch-member-row')) prev.focus();
                                }
                            });
                        }

                        const sdAll = document.getElementById('batch-select-all');
                        if (sdAll) sdAll.checked = false;

                    } catch (err) {
                        console.error(err);
                        showToast("Failed to load members.", 'error');
                    }
                });
            }

            const cbSelectAll = document.getElementById('batch-select-all');
            if (cbSelectAll) {
                cbSelectAll.addEventListener('change', (e) => {
                    const isChecked = e.target.checked;
                    document.querySelectorAll('.batch-member-row').forEach(row => {
                        const currentlySelected = row.getAttribute('aria-selected') === 'true';
                        if (currentlySelected !== isChecked) {
                            row.setAttribute('aria-selected', isChecked);
                            const cbBox = row.querySelector('.custom-checkbox');
                            if (isChecked) {
                                cbBox.innerHTML = '✓';
                                cbBox.style.background = 'var(--color-primary)';
                                cbBox.style.color = 'white';
                                cbBox.style.borderColor = 'var(--color-primary)';
                            } else {
                                cbBox.innerHTML = '';
                                cbBox.style.background = '#fff';
                                cbBox.style.borderColor = 'var(--color-label-gray)';
                            }
                        }
                    });
                });
            }

            const batchFormSubmitHandler = document.getElementById('form-batch-entry');
            batchFormSubmitHandler.addEventListener('submit', async (e) => {
                e.preventDefault();

                const selectedRows = Array.from(document.querySelectorAll('.batch-member-row[aria-selected="true"]'));
                if (selectedRows.length === 0) {
                    showToast("Please select at least one member to record attendance.", 'error');
                    return;
                }

                const pwdIds = selectedRows.map(row => row.getAttribute('data-value'));
                const pid = document.getElementById('batch_program_id').value;
                const title = document.getElementById('batch_title').value;
                const dateStr = document.getElementById('batch_date').value;
                const duration = document.getElementById('batch_duration').value || '1 day';

                const btnSave = document.getElementById('btn-save-batch');
                btnSave.disabled = true;
                btnSave.textContent = 'Saving...';

                try {
                    let newSid = "";
                    const batchModal = document.getElementById('modal-batch-entry');

                    if (batchModal && batchModal.dataset.existingSessionId) {
                        newSid = batchModal.dataset.existingSessionId;
                    } else {
                        const sRes = await fetch(`/api/programs/${pid}/sessions`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                date_str: dateStr,
                                desc: "Batch Entry UI",
                                duration: duration.toString(),
                                title: title,
                                encoded_by: "System UI"
                            })
                        });
                        if (!sRes.ok) throw new Error("Failed to create session block");
                        const sData = await sRes.json();
                        newSid = sData.session_id;
                    }

                    const aRes = await fetch(`/api/programs/sessions/${newSid}/attendances/batch`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ pwd_ids: pwdIds })
                    });
                    if (!aRes.ok) throw new Error("Failed to batch link attendances");
                    const aData = await aRes.json();

                    announceToScreenReader(`Batch Entry successful. Added ${aData.success_count} attendees. Duplicates tracked: ${aData.duplicates}`);
                    document.getElementById('modal-batch-entry').close();

                    const activePid = document.querySelector('.program-item[aria-selected="true"]')?.getAttribute('data-id');
                    await initProgramsController();
                    if (activePid) {
                        const newProgBtn = document.querySelector(`.program-item[data-id="${activePid}"]`);
                        if (newProgBtn) {
                            document.querySelectorAll('.program-item').forEach(i => i.setAttribute('aria-selected', 'false'));
                            newProgBtn.setAttribute('aria-selected', 'true');
                            newProgBtn.style.backgroundColor = 'var(--color-selected-bg)';

                            await window.loadSessionsForProgram(activePid);

                            const newSessionBtn = document.querySelector(`.session-item[data-id="${newSid}"]`);
                            if (newSessionBtn) {
                                newSessionBtn.click();
                                newSessionBtn.focus();
                            }
                        }
                    }

                } catch (err) {
                    console.error(err);
                    showToast("Errors occurred during batch entry. Check console.", 'error');
                } finally {
                    btnSave.disabled = false;
                    btnSave.textContent = 'Save Batch Entry';
                }
            });
        }
    } catch (e) {
        console.error("Failed to load programs", e);
    }

    // Attach all static modals that exist in programs.html
    bindProgramModals();
}

// Shared logic to open the batch-entry modal targeting an existing session.
// Used by both the session context-menu "Add Participants" option and the
// "Batch Add" button in the Attendees lane header.
window.openBatchEntryForSession = async function (sid) {
    const modalBatchEntry = document.getElementById('modal-batch-entry');
    if (!modalBatchEntry) return;

    modalBatchEntry.dataset.existingSessionId = sid;
    const detailsPanel = document.getElementById('batch-session-details-panel');
    if (detailsPanel) detailsPanel.style.display = 'none';

    const tb = document.getElementById('batch_title');
    if (tb) { tb.removeAttribute('required'); tb.value = "Direct Add"; tb.disabled = true; }
    const td = document.getElementById('batch_date');
    if (td) { td.removeAttribute('required'); td.value = new Date().toISOString().split('T')[0]; td.disabled = true; }

    const brgySelect = document.getElementById('batch_filter_brgy');
    if (brgySelect && brgySelect.options.length <= 1) {
        try {
            const constants = await ApiClient.get('/constants');
            populateSelect('batch_filter_brgy', constants.barangays, '- All Barangays -');
            populateSelect('batch_filter_civil', constants.civil_status, '- Civil Status -');
            populateSelect('batch_filter_voter', constants.voter_status, '- Voter Status -');
            populateSelect('batch_filter_disability', constants.disabilities, '- Primary Disability -');
            populateSelect('batch_filter_education', constants.education, '- Education -');
            populateSelect('batch_filter_skill', constants.skills, '- Skill -');
        } catch (e) { console.error("Filter populate error:", e); }
    }

    const pList = document.getElementById('batch-members-list');
    if (pList) pList.innerHTML = '<li style="padding: 20px; text-align: center; color: var(--color-label-gray);">Ready to search members for this activity...</li>';
    const selAll = document.getElementById('batch-select-all');
    if (selAll) selAll.checked = false;

    modalBatchEntry.showModal();
};

function bindSessionClicks() {
    document.querySelectorAll('.session-item').forEach(item => {
        // --- 1. SESSION CLICK HANDLER ---
        item.addEventListener('click', async (e) => {
            // Prevent triggering click if user clicked the kebab menu directly
            if (e.target.closest('.btn-kebab')) return;

            document.querySelectorAll('.session-item').forEach(i => i.setAttribute('aria-selected', 'false'));
            e.currentTarget.setAttribute('aria-selected', 'true');

            const sid = e.currentTarget.getAttribute('data-id');
            AppState.activeSessionId = sid;
            const sTitle = e.currentTarget.getAttribute('aria-label') || "Session";

            // Build lane 3 header
            document.getElementById('attendees-header').innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: flex-end; width:100%; border-bottom: 2px solid #cbd5e1; padding-bottom: 8px;">
                    <div>
                        <h2 id="lane3-title" style="margin:0; font-size:1.4rem; color:#1e293b;">Attendees</h2>
                        <span style="font-size:0.9em; color:#64748b;">${sTitle.split('.')[0]}</span>
                    </div>
                    <div style="display: flex; gap: 8px;">
                        <button id="btn-add-attendee" class="btn-primary" aria-label="Add individual attendee to this session" style="padding: 4px 12px; font-size: 0.9em;">+ Add Person</button>
                        <button id="btn-batch-entry" class="btn-outline" aria-label="Add multiple attendees at once" style="padding: 4px 12px; font-size: 0.9em;">👥 Batch Add</button>
                        <button id="btn-export-roster" class="btn-secondary" aria-label="Export roster for this session" style="padding: 4px 12px; font-size: 0.9em;">📥 Export</button>
                    </div>
                </div>
            `;
            announceToScreenReader(`Selected session. Loading attendees for ${sTitle}`);

            // Fetch attendees
            const data = await ApiClient.get(`/programs/sessions/${sid}/attendances`);
            const attList = document.getElementById('attendees-list');

            if (!data.attendances || data.attendances.length === 0) {
                attList.innerHTML = '<div style="padding: 1rem; text-align: center; color: #64748b;">No attendees yet.\n<br/>Use + Add Person or batch enter from the Program lane.</div>';
                setListBusy(attList, false);
                announceToScreenReader(`List of Attendees opened for ${sTitle.split('.')[0]}. No attendees yet.`);
            } else {
                setListBusy(attList, true);

                const htmlItems = data.attendances.map(a => {
                    let badgeHtml = '';
                    const status = a[5] || 'Active';
                    if (status !== 'Active') {
                        let statusClass = 'badge-active';
                        if (status === 'Inactive') statusClass = 'badge-inactive';
                        else if (status === 'Deceased') statusClass = 'badge-deceased';
                        else if (status === 'Transferred Residence') statusClass = 'badge-transferred';
                        badgeHtml = `<span class="status-badge ${statusClass}" style="margin-left: 8px;">${status}</span>`;
                    }

                    return `
                    <button class="list-item att-item" role="option" tabindex="0" data-pwd="${a[0]}" data-att="${a[4]}" aria-label="${a[1]} ${a[2]}, ${a[3]}">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div>
                                <div style="font-weight: 500; color: #0f172a; text-align: left;">${a[1]} ${a[2]} ${badgeHtml}</div>
                                <div style="font-size: 0.85em; color: #475569; text-align: left; display: flex; gap: 12px;"><span>🆔 ${a[0]}</span><span>📍 ${a[3] || 'Unassigned'}</span></div>
                            </div>
                            <div class="att-kebab" aria-hidden="true" title="Options" style="padding: 4px; color: #64748b; font-weight: bold;">⋮</div>
                        </div>
                        <div class="sr-only">Press Space to view profile, or Shift+F10 for options.</div>
                    </button>
                    `;
                });

                renderChunked(attList, htmlItems, 80, () => {
                    setListBusy(attList, false);
                    announceToScreenReader(`List of Attendees opened for ${sTitle.split('.')[0]}. ${data.attendances.length} attendee${data.attendances.length === 1 ? '' : 's'} found.`);
                });

                bindAttendeeClicks();
            }


            // --- REBIND BUTTONS IN HEADER ONLY AFTER IT IS RENDERED ONCE ---

            // Export Roster Bindings
            const btnExportRoster = document.getElementById('btn-export-roster');
            if (btnExportRoster) {
                btnExportRoster.addEventListener('click', async () => {
                    document.getElementById('export-session-id').value = sid;

                    const activePid = document.querySelector('.program-item[aria-selected="true"]')?.getAttribute('data-id');
                    let savedMappings = null;
                    if (activePid) {
                        try {
                            const res = await ApiClient.get(`/programs/${activePid}/export_template`);
                            if (res && res.export_template) {
                                savedMappings = JSON.parse(res.export_template);
                            }
                        } catch (e) { /* No saved export template for this program yet -- use defaults */ }
                    }
                    window.renderExportFieldOptions(savedMappings);
                    document.getElementById('modal-export-fields').showModal();
                });
            }

            // Add individual attendee bindings
            const btnAddAtt = document.getElementById('btn-add-attendee');
            if (btnAddAtt) {
                btnAddAtt.addEventListener('click', async () => {
                    try {
                        const mData = await ApiClient.get('/members?active_only=true');
                        const sel = document.getElementById('single_attendee_id');
                        if (mData.members) {
                            sel.innerHTML = '<option value="">-- Select Member --</option>' + mData.members.map(m =>
                                `<option value="${m[0]}">${m[1]} ${m[3]} (${m[0]})</option>`
                            ).join('');
                        }

                        document.getElementById('modal-add-attendee').showModal();
                    } catch (err) {
                        showToast("Failed to load members for dropdown.", 'error');
                    }
                });
            }

            // Batch/bulk attendee bindings
            const btnBatchLocal = document.getElementById('btn-batch-entry');
            if (btnBatchLocal) {
                btnBatchLocal.addEventListener('click', async () => {
                    await window.openBatchEntryForSession(sid);
                });
            }
        });

        // --- 2. SESSION CONTEXT MENU HANDLER ---
        const openSessionCtx = (e) => {
            e.preventDefault();
            e.stopPropagation();
            const sid = item.getAttribute('data-id');
            document.getElementById('ctx-session-id').value = sid;
            document.getElementById('modal-session-menu').showModal();
            announceToScreenReader("Activity Options Menu opened. Use Tab to navigate.");
        };

        item.addEventListener('contextmenu', openSessionCtx);

        // Kebab click
        const kebab = item.querySelector('.btn-kebab');
        if (kebab) {
            // Remove previous listeners using clone if needed, but here we just bind
            kebab.addEventListener('click', openSessionCtx);
            kebab.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openSessionCtx(e);
                }
            });
        }

        // Keyboard support for the session item itself
        item.addEventListener('keydown', (e) => {
            if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                item.click();
            } else if (e.shiftKey && e.key === 'F10') {
                openSessionCtx(e);
            }
        });
    });

    // Session Modal actions
    // 1. Edit Activity Details
    const btnEditSession = document.getElementById('btn-ctx-session-edit');
    if (btnEditSession) {
        const newBtn = btnEditSession.cloneNode(true);
        btnEditSession.parentNode.replaceChild(newBtn, btnEditSession);
        newBtn.addEventListener('click', async () => {
            document.getElementById('modal-session-menu').close();
            const sid = document.getElementById('ctx-session-id').value;
            try {
                const res = await ApiClient.get(`/programs/sessions/${sid}`);
                if (res.session) {
                    const s = res.session;
                    document.getElementById('session_program_id').value = `edit:${sid}`; // Hacky way to pass it to the same form
                    document.getElementById('session_title').value = s.title || s[5] || '';
                    if (s.session_date || s[1]) {
                        const d = new Date(s.session_date || s[1]);
                        document.getElementById('session_date_month').value = String(d.getMonth() + 1).padStart(2, '0');
                        document.getElementById('session_date_day').value = String(d.getDate()).padStart(2, '0');
                        document.getElementById('session_date_year').value = String(d.getFullYear());
                    }
                    document.getElementById('session_location').value = s.location || s[8] || '';
                    document.getElementById('session_remarks').value = s.description || s[2] || '';
                    document.getElementById('modal-session-title').textContent = 'Edit Activity Details';
                    document.getElementById('btn-save-session').textContent = 'Update Activity';
                    document.getElementById('modal-new-session').showModal();
                }
            } catch (err) { showToast("Failed to load session details", 'error'); }
        });
    }

    // 2. Add Participants (Batch)
    const btnAddBatchFromCtx = document.getElementById('btn-ctx-session-add-participants');
    if (btnAddBatchFromCtx) {
        const newBtnBatch = btnAddBatchFromCtx.cloneNode(true);
        btnAddBatchFromCtx.parentNode.replaceChild(newBtnBatch, btnAddBatchFromCtx);
        newBtnBatch.addEventListener('click', async () => {
            document.getElementById('modal-session-menu').close();
            const sid = document.getElementById('ctx-session-id').value;
            if (!sid) return;
            await window.openBatchEntryForSession(sid);
        });
    }

    // 3. Duplicate Activity Entry
    const btnDuplicateSession = document.getElementById('btn-ctx-session-duplicate');
    if (btnDuplicateSession) {
        const newBtn = btnDuplicateSession.cloneNode(true);
        btnDuplicateSession.parentNode.replaceChild(newBtn, btnDuplicateSession);
        newBtn.addEventListener('click', async () => {
            document.getElementById('modal-session-menu').close();
            const sid = document.getElementById('ctx-session-id').value;
            try {
                const res = await ApiClient.get(`/programs/sessions/${sid}`);
                if (res.session) {
                    const s = res.session;
                    const activePid = document.querySelector('.program-item[aria-selected="true"]')?.getAttribute('data-id');
                    document.getElementById('session_program_id').value = activePid || '';
                    document.getElementById('session_title').value = `[Copy] ${s.title || s[5] || ''}`;
                    // Set date to today automatically
                    const today = new Date();
                    document.getElementById('session_date_month').value = String(today.getMonth() + 1).padStart(2, '0');
                    document.getElementById('session_date_day').value = String(today.getDate()).padStart(2, '0');
                    document.getElementById('session_date_year').value = String(today.getFullYear());

                    document.getElementById('session_location').value = s.location || s[8] || '';
                    document.getElementById('session_remarks').value = s.description || s[2] || '';

                    document.getElementById('duplicate_from_sid').value = sid;
                    document.getElementById('duplicate-copy-attendees-wrapper').style.display = 'block';

                    document.getElementById('modal-session-title').textContent = 'Duplicate Activity';
                    document.getElementById('btn-save-session').textContent = 'Create Copy';
                    document.getElementById('modal-new-session').showModal();
                }
            } catch (err) { showToast("Failed to load activity to duplicate", 'error'); }
        });
    }

    // 4. Export Session Data
    const btnExportSession = document.getElementById('btn-ctx-session-export');
    if (btnExportSession) {
        const newBtn = btnExportSession.cloneNode(true);
        btnExportSession.parentNode.replaceChild(newBtn, btnExportSession);
        newBtn.addEventListener('click', async () => {
            document.getElementById('modal-session-menu').close();
            const sid = document.getElementById('ctx-session-id').value;
            document.getElementById('export-session-id').value = sid;

            const activePid = document.querySelector('.program-item[aria-selected="true"]')?.getAttribute('data-id');
            let savedMappings = null;
            if (activePid) {
                try {
                    const res = await ApiClient.get(`/programs/${activePid}/export_template`);
                    if (res && res.export_template) {
                        savedMappings = JSON.parse(res.export_template);
                    }
                } catch (e) { /* No saved export template for this program yet -- use defaults */ }
            }
            window.renderExportFieldOptions(savedMappings);
            document.getElementById('modal-export-fields').showModal();
        });
    }

    // 5. View Activity Bio
    const btnBioSession = document.getElementById('btn-ctx-session-bio');
    if (btnBioSession) {
        const newBtn = btnBioSession.cloneNode(true);
        btnBioSession.parentNode.replaceChild(newBtn, btnBioSession);
        newBtn.addEventListener('click', async () => {
            document.getElementById('modal-session-menu').close();
            const sid = document.getElementById('ctx-session-id').value;
            try {
                const res = await ApiClient.get(`/programs/sessions/${sid}`);
                if (res.session) {
                    const s = res.session;

                    const activeProg = document.querySelector('.program-item[aria-selected="true"]');
                    const titleParts = activeProg ? (activeProg.getAttribute('aria-label') || '').split(',') : ['Unknown Program'];

                    document.getElementById('sbio-title').textContent = s.title || s[5] || 'Activity Entry';
                    document.getElementById('sbio-program-name').textContent = titleParts[0];
                    if (s.session_date || s[1]) {
                        document.getElementById('sbio-date').textContent = new Date(s.session_date || s[1]).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
                    }
                    document.getElementById('sbio-location').textContent = s.location || s[8] || 'Not specified';
                    document.getElementById('sbio-encoder').textContent = s.encoded_by || s[6] || 'System UI';
                    document.getElementById('sbio-total-att').textContent = s.att_count !== undefined ? s.att_count : (s[7] || 0);
                    document.getElementById('sbio-remarks').textContent = s.description || s[2] || 'No remarks recorded.';

                    // Fetch attendees for bio
                    document.getElementById('sbio-attendees').innerHTML = '<li style="color:#64748b;">Loading roster...</li>';
                    document.getElementById('modal-session-bio').showModal();

                    const attRes = await ApiClient.get(`/programs/sessions/${sid}/attendances`);
                    if (attRes.attendances && attRes.attendances.length > 0) {
                        document.getElementById('sbio-attendees').innerHTML = attRes.attendances.map(a => `<li>${a[1]} ${a[2]} (ID: ${a[0]})</li>`).join('');
                        document.getElementById('sbio-total-att').textContent = attRes.attendances.length;
                    } else {
                        document.getElementById('sbio-attendees').innerHTML = '<li style="color:#64748b;">No participants recorded.</li>';
                    }
                }
            } catch (err) { showToast("Failed to load Activity Bio", 'error'); }
        });
    }

    // Form handlers
    const formAddAtt = document.getElementById('form-add-attendee');
    if (formAddAtt) {
        const newForm = formAddAtt.cloneNode(true);
        formAddAtt.parentNode.replaceChild(newForm, formAddAtt);
        newForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const sid = AppState.activeSessionId;
            const pwdId = document.getElementById('single_attendee_id').value;
            if (!sid || !pwdId) return;

            try {
                const res = await fetch(`/api/programs/sessions/${sid}/attendances/batch`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ pwd_ids: [pwdId] })
                });

                if (res.ok) {
                    announceToScreenReader("Person added to activity.");
                    document.getElementById('modal-add-attendee').close();
                    document.querySelector(`.session-item[data-id="${sid}"]`).click();
                } else {
                    const err = await res.json();
                    showToast("Failed to add person. They might already be listed.", 'error');
                }
            } catch (err) {
                showToast("Network error.", 'error');
            }
        });
    }
}

function bindAttendeeClicks() {
    const attList = document.getElementById('attendees-list');
    if (!attList || attList._attDelegated) return;
    attList._attDelegated = true;

    // Click delegation
    attList.addEventListener('click', (e) => {
        if (e.target.closest('.att-kebab')) {
            e.preventDefault();
            e.stopPropagation();
            const item = e.target.closest('.att-item');
            if (!item) return;
            const pwdId = item.getAttribute('data-pwd');
            const attId = item.getAttribute('data-att');
            document.getElementById('ctx-att-id').value = attId;
            document.getElementById('ctx-att-pwd').value = pwdId;
            document.getElementById('modal-attendee-menu').showModal();
            announceToScreenReader("Attendee Options Menu opened.");
            return;
        }
        const item = e.target.closest('.att-item');
        if (!item) return;
        const pwdId = item.getAttribute('data-pwd');
        if (window.openMember360) window.openMember360(pwdId);
    });

    // Context menu delegation
    attList.addEventListener('contextmenu', (e) => {
        const item = e.target.closest('.att-item');
        if (!item) return;
        e.preventDefault();
        e.stopPropagation();
        const pwdId = item.getAttribute('data-pwd');
        const attId = item.getAttribute('data-att');
        document.getElementById('ctx-att-id').value = attId;
        document.getElementById('ctx-att-pwd').value = pwdId;
        document.getElementById('modal-attendee-menu').showModal();
        announceToScreenReader("Attendee Options Menu opened.");
    });

    // Keyboard support: Shift+F10 opens the same options menu as right-click.
    // (The row's sr-only hint text promises this shortcut; it must actually be wired.)
    attList.addEventListener('keydown', (e) => {
        if (e.shiftKey && e.key === 'F10') {
            const item = e.target.closest('.att-item');
            if (!item) return;
            e.preventDefault();
            e.stopPropagation();
            const pwdId = item.getAttribute('data-pwd');
            const attId = item.getAttribute('data-att');
            document.getElementById('ctx-att-id').value = attId;
            document.getElementById('ctx-att-pwd').value = pwdId;
            document.getElementById('modal-attendee-menu').showModal();
            announceToScreenReader("Attendee Options Menu opened.");
        }
    });


    const btnRemoveAtt = document.getElementById('btn-ctx-att-remove');
    if (btnRemoveAtt) {
        const newBtn = btnRemoveAtt.cloneNode(true);
        btnRemoveAtt.parentNode.replaceChild(newBtn, btnRemoveAtt);
        newBtn.addEventListener('click', () => {
            document.getElementById('modal-attendee-menu').close();
            const pwdId = document.getElementById('ctx-att-pwd').value;
            const sid = AppState.activeSessionId;
            if (!pwdId || !sid) return;

            // Open custom reason modal instead of plain confirm()
            document.getElementById('remove_att_pwd_id').value = pwdId;
            document.getElementById('remove_att_session_id').value = sid;
            document.getElementById('remove_att_rsn').value = '';
            document.getElementById('modal-remove-att-reason').showModal();
        });
    }

    const formRemoveAtt = document.getElementById('form-remove-att');
    if (formRemoveAtt) {
        const newForm = formRemoveAtt.cloneNode(true);
        formRemoveAtt.parentNode.replaceChild(newForm, formRemoveAtt);
        newForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const pwdId = document.getElementById('remove_att_pwd_id').value;
            const sid = document.getElementById('remove_att_session_id').value;
            const rsn = document.getElementById('remove_att_rsn').value;
            if (!pwdId || !sid || !rsn.trim()) return;

            import('./auth.js').then(m => {
                m.AuthController.requestActionAuth('require_pin_delete', async () => {
                    try {
                        const res = await ApiClient.delete(`/programs/sessions/${sid}/attendances/${encodeURIComponent(pwdId)}?reason=${encodeURIComponent(rsn)}`);
                        if (res.success || res.status === 'success') {
                            document.getElementById('modal-remove-att-reason').close();
                            announceToScreenReader("Person removed successfully.");
                            const activeItem = document.querySelector(`.session-item[data-id="${sid}"]`);
                            if (activeItem) activeItem.click();
                        }
                    } catch (err) {
                        showToast("Failed to remove attendee.", 'error');
                    }
                }, "Participant Removal");
            });
        });
    }

    const btnViewProfile = document.getElementById('btn-ctx-att-view-profile');
    if (btnViewProfile) {
        const newBtn = btnViewProfile.cloneNode(true);
        btnViewProfile.parentNode.replaceChild(newBtn, btnViewProfile);
        newBtn.addEventListener('click', () => {
            document.getElementById('modal-attendee-menu').close();
            const pwdId = document.getElementById('ctx-att-pwd').value;
            if (window.openMember360) window.openMember360(pwdId);
        });
    }

    const btnCopyContact = document.getElementById('btn-ctx-att-copy-contact');
    if (btnCopyContact) {
        const newBtn = btnCopyContact.cloneNode(true);
        btnCopyContact.parentNode.replaceChild(newBtn, btnCopyContact);
        newBtn.addEventListener('click', async () => {
            document.getElementById('modal-attendee-menu').close();
            const pwdId = document.getElementById('ctx-att-pwd').value;
            if (!pwdId) return;
            try {
                const res = await ApiClient.get(`/members/${encodeURIComponent(pwdId)}`);
                if (res.member) {
                    const m = res.member;
                    // The user ONLY wants the contact number
                    const cp = m.contact_number || 'No contact number';

                    if (navigator.clipboard) {
                        await navigator.clipboard.writeText(cp);
                        showToast(`Copied: ${cp}`, 'success');
                        announceToScreenReader(`Copied contact number: ${cp}`);
                    } else {
                        showToast("Clipboard not available.", 'error');
                    }
                }
            } catch (err) {
                showToast("Failed to fetch contact details.", 'error');
            }
        });
    }
}

// --- LIVE EXCEL BUILDER EXPORT LOGIC ---
const EXCEL_EXPORT_FIELDS = [
    { id: 'f_fn', key: '[1]', label: 'First Name', defaultCell: 'A4' },
    { id: 'f_ln', key: '[3]', label: 'Last Name', defaultCell: 'B4' },
    { id: 'f_mn', key: '[2]', label: 'Middle Name', defaultCell: 'C4' },
    { id: 'f_brgy', key: '[12]', label: 'Barangay', defaultCell: 'D4' },
    { id: 'f_loc', key: '[13]', label: 'Exact Location (Purok)', defaultCell: 'E4' },
    { id: 'f_dob', key: '[5]', label: 'Date of Birth', defaultCell: 'F4' },
    { id: 'f_pwd', key: '[0]', label: 'PWD ID', defaultCell: 'G4' },
    { id: 'f_img', key: 'photo', label: 'Image', defaultCell: 'H4' },
    { id: 'f_age', key: 'age', label: 'Age', defaultCell: '' },
    { id: 'f_sex', key: '[6]', label: 'Sex', defaultCell: '' },
    { id: 'f_civil', key: '[7]', label: 'Civil Status', defaultCell: '' },
    { id: 'f_contact', key: '[22]', label: 'Contact Number', defaultCell: '' },
    { id: 'f_disab', key: '[9]', label: 'Disabilities', defaultCell: '' },
    { id: 'f_guardian', key: '[19]', label: 'Guardian Name', defaultCell: '' }
];

window.renderExportFieldOptions = function (savedMappings = null) {
    const container = document.getElementById('export-fields-builder-list');
    if (!container) return;

    // Convert saved mappings into a look-up map
    const userMap = {};
    if (savedMappings && Array.isArray(savedMappings)) {
        savedMappings.forEach(m => userMap[m.key] = m);
    }

    container.innerHTML = EXCEL_EXPORT_FIELDS.map(f => {
        const userOverride = userMap[f.key];
        const isChecked = userOverride ? true : (savedMappings ? false : !!f.defaultCell);
        const cellValue = userOverride ? userOverride.cell : (f.defaultCell || '');

        return `
        <div style="display: flex; align-items: center; gap: 12px; background: #fff; padding: 8px 12px; border: 1px solid var(--color-border); border-radius: 6px;">
            <label style="display: flex; align-items: center; gap: 8px; flex: 1; cursor: pointer; margin: 0;">
                <input type="checkbox" id="chk_${f.id}" class="export-field-cb" data-key="${f.key}" data-label="${f.label}" ${isChecked ? 'checked' : ''}>
                <span style="font-weight: 500; font-size: 0.9em; color: var(--color-text-body);">${f.label}</span>
            </label>
            <div style="display: flex; align-items: center; gap: 6px;">
                <span style="font-size: 0.8em; color: var(--color-label-gray);">Cell:</span>
                <input type="text" id="cell_${f.id}" class="form-control export-cell-input" style="width: 70px; text-align: center; font-weight: bold; text-transform: uppercase;" value="${cellValue}" placeholder="e.g. A4" ${isChecked ? '' : 'disabled'}>
            </div>
        </div>
        `;
    }).join('');

    // Attach listeners
    document.querySelectorAll('.export-field-cb').forEach(cb => {
        cb.addEventListener('change', (e) => handleFieldCheckboxChange(e.target));
    });

    document.querySelectorAll('.export-cell-input').forEach(input => {
        input.addEventListener('input', (e) => handleCellInput(e.target));
        input.addEventListener('blur', () => updateLivePreview());
    });

    updateLivePreview();
};

function getNextExcelColumn(colStr) {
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

function parseCellCoordinates(cell) {
    const match = cell.toUpperCase().match(/^([A-Z]+)(\d+)$/);
    if (match) return { col: match[1], row: parseInt(match[2], 10) };
    return null;
}

function handleFieldCheckboxChange(cb) {
    const id = cb.id.replace('chk_', '');
    const cellInput = document.getElementById(`cell_${id}`);

    if (cb.checked) {
        cellInput.disabled = false;
        if (!cellInput.value) {
            // Smart Suggestion Logic: find the last checked item with a valid coordinate
            const allChecked = Array.from(document.querySelectorAll('.export-field-cb:checked')).filter(c => c.id !== cb.id);
            if (allChecked.length > 0) {
                const lastCheckedId = allChecked[allChecked.length - 1].id.replace('chk_', '');
                const lastCellVal = document.getElementById(`cell_${lastCheckedId}`).value;
                const parsed = parseCellCoordinates(lastCellVal);
                if (parsed) {
                    const nextCol = getNextExcelColumn(parsed.col);
                    cellInput.value = nextCol + parsed.row;
                }
            }
        }
        cellInput.focus();
    } else {
        cellInput.disabled = true;
        // Do not clear value, so they can re-check it without losing data.
    }
    updateLivePreview();
}

function handleCellInput(input) {
    // Sanitization: Remove whitespace and non-alphanumeric, uppercase
    let val = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    input.value = val;
    // Don't live update grid on every keystroke if it feels laggy, but blur works well.
    updateLivePreview();
}

function updateLivePreview() {
    const grid = document.getElementById('live-excel-preview');
    if (!grid) return;

    const msgEl = document.getElementById('export-validation-msg');
    const btnExport = document.getElementById('btn-confirm-export');

    // Clear grid completely
    grid.innerHTML = `
        <div style="background: var(--color-border);"></div>
        <div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">A</div>
        <div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">B</div>
        <div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">C</div>
        <div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">D</div>
        <div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">E</div>
        <div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">F</div>
        <div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">G</div>
        <div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">H</div>
        <div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">I</div>
        <div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">J</div>
    `;

    const activeFields = [];
    const cellMap = new Map(); // to check for conflicts
    const colMap = new Map(); // to check for soft warnings

    document.querySelectorAll('.export-field-cb:checked').forEach(cb => {
        const id = cb.id.replace('chk_', '');
        const cell = document.getElementById(`cell_${id}`).value;
        const parsed = parseCellCoordinates(cell);
        if (parsed) {
            activeFields.push({ label: cb.dataset.label, col: parsed.col, row: parsed.row, raw: cell });

            if (cellMap.has(cell)) cellMap.set(cell, cellMap.get(cell) + 1);
            else cellMap.set(cell, 1);

            if (colMap.has(parsed.col)) colMap.set(parsed.col, colMap.get(parsed.col) + 1);
            else colMap.set(parsed.col, 1);
        }
    });

    let hasCriticalError = false;
    let hasWarning = false;

    // Strict validation: empty fields?
    const allChecked = document.querySelectorAll('.export-field-cb:checked');
    if (activeFields.length < allChecked.length) {
        msgEl.textContent = "Some selected fields have invalid or missing coordinates.";
        msgEl.style.color = "var(--color-danger)";
        hasCriticalError = true;
    } else if (Array.from(cellMap.values()).some(count => count > 1)) {
        msgEl.textContent = "CRITICAL: Multiple fields are mapped to the exact same cell!";
        msgEl.style.color = "var(--color-danger)";
        hasCriticalError = true;
    } else if (Array.from(colMap.values()).some(count => count > 1)) {
        msgEl.textContent = "Warning: Multiple fields share the same column. Data may overlap vertically.";
        msgEl.style.color = "var(--color-warning)"; // AA-safe amber (5.02:1)
        hasWarning = true;
    } else {
        msgEl.textContent = "Mapping looks good!";
        msgEl.style.color = "var(--color-success)";
    }

    btnExport.disabled = hasCriticalError || activeFields.length === 0;

    // Determine grid bounds based on active fields (min to max row, max col)
    let maxRow = 1;
    let maxColCode = 10; // 'J' is 10

    activeFields.forEach(f => {
        if (f.row > maxRow) maxRow = f.row;
        let p = 1, code = 0;
        for (let i = f.col.length - 1; i >= 0; i--) {
            code += (f.col.charCodeAt(i) - 64) * p;
            p *= 26;
        }
        if (code > maxColCode) maxColCode = code > 26 ? 26 : code; // cap at Z for visual sanity
    });

    // Make sure we show at least 5 rows below the highest row for the "..." effect
    const displayMaxRow = Math.max(10, maxRow + 5);

    // Dynamically insert headers if maxCol > 10
    if (maxColCode > 10) {
        grid.style.gridTemplateColumns = `40px repeat(${maxColCode}, minmax(60px, 1fr))`;
        grid.innerHTML = '<div style="background: var(--color-border);"></div>';
        for (let c = 1; c <= maxColCode; c++) {
            let nextCol = "";
            let result = c;
            while (result > 0) {
                let m = (result - 1) % 26;
                nextCol = String.fromCharCode(65 + m) + nextCol;
                result = Math.floor((result - m) / 26);
            }
            grid.innerHTML += `<div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">${nextCol}</div>`;
        }
    }

    const gridCells = new Map();
    activeFields.forEach(f => {
        gridCells.set(`${f.col}${f.row}`, `<div style="background: #e0f2fe; color: #0369a1; padding: 4px; font-weight: bold; font-size: 0.75em; word-break: break-word; text-align: center; border-radius: 4px; line-height: 1.2;">${f.label}</div>`);
        gridCells.set(`${f.col}${f.row + 1}`, `<div style="color: var(--color-label-gray); text-align: center; font-size: 0.8em; margin-top: 4px;">...</div>`);
        gridCells.set(`${f.col}${f.row + 2}`, `<div style="color: var(--color-label-gray); text-align: center; font-size: 0.8em;">...</div>`);
    });

    // Render cells
    for (let r = 1; r <= displayMaxRow; r++) {
        grid.innerHTML += `<div style="background: var(--color-border); text-align: center; font-weight: bold; padding: 4px;">${r}</div>`;
        for (let c = 1; c <= maxColCode; c++) {
            let nextCol = "";
            let result = c;
            while (result > 0) {
                let m = (result - 1) % 26;
                nextCol = String.fromCharCode(65 + m) + nextCol;
                result = Math.floor((result - m) / 26);
            }

            const cellId = `${nextCol}${r}`;
            const content = gridCells.get(cellId) || '';
            grid.innerHTML += `<div style="background: #fff; border: 1px dotted var(--color-border); min-height: 28px; padding: 2px;">${content}</div>`;
        }
    }
}

export function bindProgramModals() {
    const formExportConfig = document.getElementById('form-export-config');
    if (formExportConfig) {
        formExportConfig.addEventListener('submit', async (e) => {
            e.preventDefault();

            const sid = document.getElementById('export-session-id').value;
            const filename = document.getElementById('export_filename').value;
            const sheetTitle = document.getElementById('export_sheet_title').value;

            const mappings = [];
            document.querySelectorAll('.export-field-cb:checked').forEach(cb => {
                const id = cb.id.replace('chk_', '');
                const cell = document.getElementById(`cell_${id}`).value;
                mappings.push({
                    key: cb.dataset.key,
                    label: cb.dataset.label,
                    cell: cell
                });
            });

            const payload = {
                filename: filename || `Session_${sid}_Export`,
                sheet_title: sheetTitle,
                mappings: mappings
            };

            const btnExport = document.getElementById('btn-confirm-export');
            const originalText = btnExport.textContent;

            import('./auth.js').then(m => {
                m.AuthController.requestActionAuth('require_pin_export', async () => {
                    btnExport.textContent = 'Generating...';
                    btnExport.disabled = true;

                    try {
                        const res = await fetch(`/api/programs/sessions/${sid}/export/live_excel`, {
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
                                document.getElementById('modal-export-fields').close();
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
                        btnExport.textContent = originalText;
                        btnExport.disabled = false;
                    }
                }, "Excel Export");
            });
        });

        // Rendered when the modal opens, not at page load.
    }

    // --- FOCUS TRAP for Export Modal (Screen Reader Lock) ---
    const exportModal = document.getElementById('modal-export-fields');
    if (exportModal) {
        exportModal.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') {
                const focusable = exportModal.querySelectorAll(
                    'input:not([disabled]):not([tabindex="-1"]), button:not([disabled]), [tabindex="0"]'
                );
                if (focusable.length === 0) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (e.shiftKey) {
                    if (document.activeElement === first) { e.preventDefault(); last.focus(); }
                } else {
                    if (document.activeElement === last) { e.preventDefault(); first.focus(); }
                }
            }
            if (e.key === 'Escape') { exportModal.close(); }
        });

        // When modal opens, auto-focus first input
        const observer = new MutationObserver(() => {
            if (exportModal.open) {
                const firstInput = exportModal.querySelector('input:not([disabled])');
                if (firstInput) firstInput.focus();
            }
        });
        observer.observe(exportModal, { attributes: true, attributeFilter: ['open'] });
    }

    // Make the right pane preview grid inert to screen readers
    const previewGrid = document.getElementById('live-excel-preview');
    if (previewGrid) {
        previewGrid.setAttribute('aria-hidden', 'true');
        previewGrid.setAttribute('role', 'presentation');
    }




    // Void Handlers attached to standard forms
    const formVoid = document.getElementById('form-void-session');
    if (formVoid) {
        const newFormVoid = formVoid.cloneNode(true);
        formVoid.parentNode.replaceChild(newFormVoid, formVoid);
        newFormVoid.addEventListener('submit', async (e) => {
            e.preventDefault();
            const sid = document.getElementById('ctx-session-id').value;
            const reason = document.getElementById('void_rsn').value;

            import('./auth.js').then(m => {
                m.AuthController.requestActionAuth('require_pin_delete', async () => {
                    try {
                        const r = await fetch(`/api/programs/sessions/${sid}/void`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ reason, user: 'System UI' })
                        });
                        if (r.ok) {
                            announceToScreenReader("Activity voided.");
                            showToast("Activity entry has been voided.", 'success');
                            document.getElementById('modal-void-reason').close();
                            const activePid = document.querySelector('.program-item[aria-selected="true"]')?.getAttribute('data-id');
                            if (activePid) {
                                await window.loadSessionsForProgram(activePid);
                            }
                        } else {
                            showToast("Failed to void activity.", 'error');
                        }
                    } catch (err) { showToast("Network error.", 'error'); }
                }, "Voiding Activity");
            });
        });
    }

    // Change Date Handlers
    const btnChangeDate = document.getElementById('btn-ctx-change-date');
    if (btnChangeDate) {
        const newBtn = btnChangeDate.cloneNode(true);
        btnChangeDate.parentNode.replaceChild(newBtn, btnChangeDate);
        newBtn.addEventListener('click', async () => {
            document.getElementById('modal-session-menu').close();
            const sid = document.getElementById('ctx-session-id').value;
            try {
                const res = await ApiClient.get(`/programs/sessions/${sid}`);
                if (res.session && (res.session.session_date || res.session[1])) {
                    document.getElementById('new_date').value = res.session.session_date || res.session[1];
                }
                document.getElementById('change_date_desc').value = (res.session && res.session.description) || '';
                document.getElementById('change_date_title').value = (res.session && res.session.title) || '';
                document.getElementById('change_date_location').value = (res.session && res.session.location) || '';
                document.getElementById('modal-change-date').showModal();
            } catch (e) {
                showToast('Could not load current date', 'error');
            }
        });
    }

    const formChangeDate = document.getElementById('form-change-date');
    if (formChangeDate) {
        const newFormChange = formChangeDate.cloneNode(true);
        formChangeDate.parentNode.replaceChild(newFormChange, formChangeDate);
        newFormChange.addEventListener('submit', async (e) => {
            e.preventDefault();
            const sid = document.getElementById('ctx-session-id').value;
            const newD = document.getElementById('new_date').value;
            const reason = document.getElementById('change_rsn').value;
            const desc = document.getElementById('change_date_desc').value;
            const title = document.getElementById('change_date_title').value;
            const location = document.getElementById('change_date_location').value;

            try {
                const payload = {
                    date_str: newD,
                    desc: desc ? `${desc}\n[Date changed: ${reason}]` : `[Date changed: ${reason}]`,
                    title: title,
                    location: location
                };
                const r = await fetch(`/api/programs/sessions/${sid}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (r.ok) {
                    announceToScreenReader(`Activity date updated successfully.`);
                    showToast("Date changed.", 'success');
                    document.getElementById('modal-change-date').close();
                    const activePid = document.querySelector('.program-item[aria-selected="true"]')?.getAttribute('data-id');
                    if (activePid) await window.loadSessionsForProgram(activePid);
                } else { showToast("Failed to change date.", 'error'); }
            } catch (err) { showToast("Network error.", 'error'); }
        });
    }

    // Add Individual Attendee submit handler
    const formAddAttendee = document.getElementById('form-add-attendee');
    if (formAddAttendee) {
        const newFormAddAtt = formAddAttendee.cloneNode(true);
        formAddAttendee.parentNode.replaceChild(newFormAddAtt, formAddAttendee);
        newFormAddAtt.addEventListener('submit', async (e) => {
            e.preventDefault();
            const sid = AppState.activeSessionId;
            const pwdId = document.getElementById('single_attendee_id').value;
            if (!sid) { showToast("No activity selected.", 'error'); return; }
            if (!pwdId) { showToast("Please select a member.", 'error'); return; }
            try {
                const res = await fetch(`/api/programs/sessions/${sid}/attendances/batch`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ pwd_ids: [pwdId] })
                });
                if (res.ok) {
                    announceToScreenReader("Person added to activity roster.");
                    showToast("Added to roster.", 'success');
                    document.getElementById('modal-add-attendee').close();
                    const sessionBtn = document.querySelector(`.session-item[data-id="${sid}"]`);
                    if (sessionBtn) sessionBtn.click();
                } else {
                    const errData = await res.json().catch(() => ({}));
                    showToast("Failed to add: " + (errData.detail || "Unknown error"), 'error');
                }
            } catch (err) {
                console.error(err);
                showToast("Network error adding attendee.", 'error');
            }
        });
    }

} // End of bindProgramModals

// F5 refresh for programs
document.addEventListener('keydown', (e) => {
    if (e.key === 'F5') {
        if (typeof ApiClient !== 'undefined' && AppState.currentView === 'programs') {
            e.preventDefault();
            initProgramsController()
                .then(() => announceToScreenReader("Program list cleanly refreshed."));
        }
    }
});

