import { AppState } from '../core/state.js';
import { announceToScreenReader, populateSelect, initDateInputHandlers, validateBirthDateInputs, renderCheckboxGrid } from '../utils/helpers.js';
import { showToast, validateFormAccessible } from '../components/ui.js';

let currentCroppedBlob = null;
let currentCroppedFilename = "";
let cropperInstance = null;

export async function initRegistrationController() {
    try {
        const regForm = document.getElementById('registration-form');
        if (!regForm) return;

        // --- PRE-INITIALIZATION: CLONE FORM ---
        // We clone the form to clear previous event listeners (useful for re-init scenarios).
        // This MUST happen first, otherwise listeners attached to segments will be lost when the form is replaced.
        const newForm = regForm.cloneNode(true);
        regForm.parentNode.replaceChild(newForm, regForm);

        const constants = await ApiClient.get('/constants');
        populateSelect('civil_status', constants.civil_status, 'Status');
        populateSelect('blood_type', constants.blood_types, 'Blood Type');
        renderCheckboxGrid('disability_cats_container', constants.disabilities, 'disability_cats');
        populateSelect('barangay', constants.barangays, 'Barangay');
        renderCheckboxGrid('skills_container', constants.skills, 'skills');
        populateSelect('education', constants.education, 'Level');
        populateSelect('voter_status', constants.voter_status, 'Status');
        populateSelect('org_scope', constants.org_scopes, 'Scope');
        populateSelect('org_position', constants.org_positions, 'Position');
        populateSelect('mobility_status', constants.mobility_status, 'Mobility Status');

        initDateInputHandlers();

        // Tooltip logic for Mobility Guidance Chart
        const mobilityTooltipBtn = newForm.querySelector('.tooltip-icon');
        const mobilityCheatSheet = document.getElementById('mobility-cheat-sheet');
        if (mobilityTooltipBtn && mobilityCheatSheet) {
            mobilityTooltipBtn.addEventListener('mouseenter', () => mobilityCheatSheet.style.display = 'block');
            mobilityTooltipBtn.addEventListener('mouseleave', () => mobilityCheatSheet.style.display = 'none');
            mobilityTooltipBtn.addEventListener('focus', () => mobilityCheatSheet.style.display = 'block');
            mobilityTooltipBtn.addEventListener('blur', () => mobilityCheatSheet.style.display = 'none');
        }

        // Bind Custom File Upload Button Logic
        const realInput = newForm.querySelector('#photo_upload');
        const customBtn = newForm.querySelector('#btn-upload-photo');
        const nameDisplay = newForm.querySelector('#photo-filename');
        const photoPreview = document.getElementById('photo-preview');

        if (realInput && customBtn && nameDisplay) {
            customBtn.addEventListener('click', () => realInput.click());
            realInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        const cropImage = document.getElementById('crop-image-target');
                        cropImage.src = ev.target.result;
                        currentCroppedFilename = file.name;

                        document.getElementById('modal-crop-photo').showModal();

                        if (cropperInstance) {
                            cropperInstance.destroy();
                        }
                        cropperInstance = new Cropper(cropImage, {
                            aspectRatio: 1,
                            viewMode: 3, // Prevent cropping outside image bounds
                            dragMode: 'move',
                            autoCropArea: 1,
                            preview: '.cropper-preview',
                            zoom: (e) => {
                                setTimeout(() => {
                                    if (cropperInstance) {
                                        const canvasData = cropperInstance.getCanvasData();
                                        const imageData = cropperInstance.getImageData();
                                        const zoomRatio = Math.round((canvasData.width / imageData.naturalWidth) * 100);
                                        const display = document.getElementById('crop-zoom-level');
                                        if (display) display.textContent = `${zoomRatio}%`;
                                    }
                                }, 10);
                            }
                        });
                        // Clear the announcer on open
                        const announcer = document.getElementById('cropper-nudge-announcer');
                        if (announcer) announcer.textContent = "";

                        announceToScreenReader("Crop photo modal opened. Use Enter to accept or Escape to cancel.");
                    };
                    reader.readAsDataURL(file);
                } else {
                    nameDisplay.textContent = "No file chosen";
                    if (photoPreview) photoPreview.src = "/api/files/placeholder";
                    currentCroppedBlob = null;
                }
            });
        }

        const btnCropAccept = document.getElementById('btn-crop-accept');
        const btnCropCancel = document.getElementById('btn-crop-cancel');
        const modalCrop = document.getElementById('modal-crop-photo');

        // --- Photo Cropper Help and Zoom Controls ---
        const btnCropHelp = document.getElementById('btn-crop-help');
        const cropperHelpOverlay = document.getElementById('cropper-help-overlay');
        const btnZoomIn = document.getElementById('btn-crop-zoom-in');
        const btnZoomOut = document.getElementById('btn-crop-zoom-out');
        const zoomLevelDisplay = document.getElementById('crop-zoom-level');

        if (btnCropHelp && cropperHelpOverlay) {
            btnCropHelp.addEventListener('click', (e) => {
                e.stopPropagation();
                if (cropperHelpOverlay.style.display === 'none') {
                    cropperHelpOverlay.style.display = 'block';
                    announceToScreenReader("Controls Help opened. Drag to move, Scroll to zoom. Use arrows to nudge. Plus and Minus to zoom.");
                } else {
                    cropperHelpOverlay.style.display = 'none';
                    announceToScreenReader("Controls Help closed.");
                }
            });
            document.addEventListener('click', (e) => {
                if (cropperHelpOverlay.style.display === 'block' && !cropperHelpOverlay.contains(e.target) && e.target !== btnCropHelp) {
                    cropperHelpOverlay.style.display = 'none';
                }
            });
        }

        if (btnZoomIn) {
            btnZoomIn.addEventListener('click', () => {
                if (cropperInstance) {
                    cropperInstance.zoom(0.1);
                    announceToScreenReader(`Zoomed in.`);
                }
            });
        }
        if (btnZoomOut) {
            btnZoomOut.addEventListener('click', () => {
                if (cropperInstance) {
                    cropperInstance.zoom(-0.1);
                    announceToScreenReader(`Zoomed out.`);
                }
            });
        }

        const btnCropReset = document.getElementById('btn-crop-reset');
        if (btnCropReset) {
            btnCropReset.addEventListener('click', () => {
                if (cropperInstance) {
                    cropperInstance.reset();
                    announceToScreenReader('Image reset to center.');
                }
            });
        }

        if (modalCrop) {
            // Attach to document to trap all keys while modal is open (resolves NVDA focus swallow)
            document.addEventListener('keydown', (e) => {
                if (!modalCrop.open || !cropperInstance) return;

                // Allow normal interaction if inside a text input (in case we add inputs later)
                if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

                const nudgeStep = e.shiftKey ? 10 : 1;
                let prevent = false;

                switch (e.key) {
                    case 'ArrowLeft':
                        cropperInstance.move(-nudgeStep, 0);
                        prevent = true;
                        announceToScreenReader(`Nudged left ${nudgeStep} pixel${nudgeStep > 1 ? 's' : ''}`);
                        break;
                    case 'ArrowRight':
                        cropperInstance.move(nudgeStep, 0);
                        prevent = true;
                        announceToScreenReader(`Nudged right ${nudgeStep} pixel${nudgeStep > 1 ? 's' : ''}`);
                        break;
                    case 'ArrowUp':
                        cropperInstance.move(0, -nudgeStep);
                        prevent = true;
                        announceToScreenReader(`Nudged up ${nudgeStep} pixel${nudgeStep > 1 ? 's' : ''}`);
                        break;
                    case 'ArrowDown':
                        cropperInstance.move(0, nudgeStep);
                        prevent = true;
                        announceToScreenReader(`Nudged down ${nudgeStep} pixel${nudgeStep > 1 ? 's' : ''}`);
                        break;
                    case '+':
                    case '=':
                        cropperInstance.zoom(0.1);
                        announceToScreenReader(`Zoomed in.`);
                        prevent = true;
                        break;
                    case '-':
                    case '_':
                        cropperInstance.zoom(-0.1);
                        announceToScreenReader(`Zoomed out.`);
                        prevent = true;
                        break;
                    case 'r':
                    case 'R':
                        cropperInstance.reset();
                        announceToScreenReader('Image reset to center.');
                        prevent = true;
                        break;
                    case '-':
                    case '_':
                        cropperInstance.zoom(-0.1);
                        announceToScreenReader(`Zoomed out.`);
                        prevent = true;
                        break;
                    case 'Enter':
                        if (btnCropAccept) btnCropAccept.click();
                        prevent = true;
                        break;
                    case 'Escape':
                        if (btnCropCancel) btnCropCancel.click();
                        // Let the dialog close natively as well
                        break;
                }

                if (prevent) {
                    e.preventDefault();
                    e.stopPropagation();
                }
            });
        }

        if (btnCropAccept) {
            btnCropAccept.addEventListener('click', () => {
                if (cropperInstance) {
                    cropperInstance.getCroppedCanvas({
                        width: 600,
                        height: 600
                    }).toBlob((blob) => {
                        currentCroppedBlob = blob;
                        nameDisplay.textContent = currentCroppedFilename + " (Cropped)";
                        if (photoPreview) photoPreview.src = URL.createObjectURL(blob);
                        announceToScreenReader(`Photo ready and cropped.`);
                        modalCrop.close();
                    }, 'image/jpeg', 0.9);
                }
            });
        }

        if (btnCropCancel) {
            btnCropCancel.addEventListener('click', () => {
                modalCrop.close();
                realInput.value = "";
                announceToScreenReader(`Crop cancelled.`);
            });
        }

        // Membership status effective date: structured historical metadata.
        const statusSelect = document.getElementById('membership_status');
        const statusDateInput = document.getElementById('status_effective_date');
        const statusDateGroup = document.getElementById('status-effective-date-group');
        const updateStatusDateState = () => {
            if (!statusSelect || !statusDateInput || !statusDateGroup) return;
            const nonActive = ['Deceased', 'Transferred Residence'].includes(statusSelect.value);
            statusDateGroup.hidden = !nonActive;
            statusDateInput.required = nonActive;
            statusDateInput.setAttribute('aria-required', nonActive ? 'true' : 'false');
        };
        if (statusSelect) statusSelect.addEventListener('change', updateStatusDateState);
        updateStatusDateState();

        // --- Registration Form Submission & Custom Validation ---
        newForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            // 1. Registration-specific validation that cannot be expressed by a
            //    single HTML [required] attribute. These checks happen before the
            //    generic validator so the error message is accurate and accessible.
            const disabilityGroup = newForm.querySelector('#disability_cats_container');
            const previousDisabilityError = newForm.querySelector('#disability-cats-error');
            if (previousDisabilityError) previousDisabilityError.remove();
            if (disabilityGroup) {
                disabilityGroup.classList.remove('error-border');
                disabilityGroup.removeAttribute('aria-invalid');
                disabilityGroup.removeAttribute('aria-describedby');
            }
            const disabilityCheckboxes = disabilityGroup
                ? Array.from(disabilityGroup.querySelectorAll('input[type="checkbox"]'))
                : [];
            const selectedDisabilities = disabilityCheckboxes.filter(cb => cb.checked);

            if (disabilityCheckboxes.length > 0 && selectedDisabilities.length === 0) {
                const firstCheckbox = disabilityCheckboxes[0];
                disabilityGroup.classList.add('error-border');
                disabilityGroup.setAttribute('aria-invalid', 'true');
                disabilityGroup.setAttribute('aria-describedby', 'disability-cats-error');

                let error = newForm.querySelector('#disability-cats-error');
                if (!error) {
                    error = document.createElement('span');
                    error.id = 'disability-cats-error';
                    error.className = 'custom-val-error';
                    error.style.color = 'var(--color-danger, #B91C1C)';
                    error.style.fontSize = '0.85em';
                    error.style.marginTop = '4px';
                    error.style.display = 'block';
                    error.style.fontWeight = '500';
                    error.setAttribute('role', 'alert');
                    disabilityGroup.parentElement.appendChild(error);
                }
                error.textContent = '⚠️ Disability Category is required. Select at least one category.';
                firstCheckbox.focus();
                announceToScreenReader('Validation Error: Select at least one disability category. Multiple categories may be selected.');
                showToast('Disability Category is required. Select at least one category.', 'error');
                return;
            }

            const birthValidation = validateBirthDateInputs({ updateUi: true });
            if (!birthValidation.valid) {
                const monthInput = newForm.querySelector('#birth_month');
                const yearInput = newForm.querySelector('#birth_year');
                const focusTarget = monthInput || yearInput;
                if (focusTarget) focusTarget.focus();
                announceToScreenReader(`Validation Error: ${birthValidation.message}`);
                showToast(birthValidation.message, 'error');
                return;
            }

            // 2. Run generic accessible required-field validation.
            if (!validateFormAccessible(newForm)) {
                return;
            }

            const btnSave = document.getElementById('btn-save');
            const originalBtnText = btnSave.innerHTML;
            btnSave.disabled = true;
            btnSave.innerHTML = "Saving...";

            try {
                const formData = new FormData(newForm);
                // Extract is_update status from hidden field
                const isUpdate = formData.get('is_update') === 'true';
                const originalId = formData.get('original_id') || null;

                // --- Phase 2: PRE-SAVE VALIDATION (Guardian & Identity/ID Check) ---
                try {
                    // 1. Guardian Requirement Check (Minors < 18)
                    const birthDateStr = formData.get('birth_date');
                    if (birthDateStr) {
                        const birthDate = new Date(birthDateStr);
                        const today = new Date();
                        let age = today.getFullYear() - birthDate.getFullYear();
                        const m = today.getMonth() - birthDate.getMonth();
                        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
                            age--;
                        }

                        if (age < 18) {
                            const gName = formData.get('guardian_name') || '';
                            const gContact = formData.get('guardian_contact') || '';
                            if (!gName.trim() || !gContact.trim()) {
                                showToast('GUARDIAN REQUIRED: For minors under 18, Guardian Name and Contact are mandatory.', 'error');
                                announceToScreenReader('Validation Error: Guardian Name and Contact are required for members under 18 years old.');
                                document.getElementById('guardian_name').focus();
                                btnSave.disabled = false;
                                btnSave.innerHTML = originalBtnText;
                                return;
                            }
                        }
                    }

                    // 2. Identity, Contact Number, and ID Security Checks
                    const valPayload = {
                        pwd_id: formData.get('pwd_id') || '',
                        first_name: formData.get('first_name') || '',
                        last_name: formData.get('last_name') || '',
                        birth_date: formData.get('birth_date') || '',
                        is_update: isUpdate,
                        original_id: originalId,
                        member_contact: formData.get('member_contact') || ''
                    };

                    const valResult = await ApiClient.post('/members/validate', valPayload);

                    if (valResult.id_conflict) {
                        const otherName = `${valResult.id_conflict[1]} ${valResult.id_conflict[2]}`;
                        window.showIDWarningModal({
                            type: 'CONFLICT',
                            pwdId: valPayload.pwd_id,
                            otherName: otherName,
                            onCancel: () => {
                                btnSave.disabled = false;
                                btnSave.innerHTML = originalBtnText;
                            }
                        });
                        return; // Halt save
                    }

                    if (valResult.identity_matches && valResult.identity_matches.length > 0) {
                        const userProceeded = await new Promise((resolve) => {
                            window.showIdentityMatchModal(valResult.identity_matches, () => resolve(true), () => resolve(false));
                        });
                        if (!userProceeded) {
                            btnSave.disabled = false;
                            btnSave.innerHTML = originalBtnText;
                            return; // Halt save
                        }
                    }

                    if (valResult.phone_matches && valResult.phone_matches.length > 0) {
                        const userProceededPhone = await new Promise((resolve) => {
                            window.showPhoneMatchModal(valResult.phone_matches, () => resolve(true), () => resolve(false));
                        });
                        if (!userProceededPhone) {
                            btnSave.disabled = false;
                            btnSave.innerHTML = originalBtnText;
                            return; // Halt save
                        }
                    }

                    if (valResult.is_migration) {
                        const userProceeded = await new Promise((resolve) => {
                            window.showIDWarningModal({
                                type: 'MIGRATION',
                                pwdId: valPayload.pwd_id,
                                originalId: originalId,
                                onConfirm: () => resolve(true),
                                onCancel: () => resolve(false)
                            });
                        });
                        if (!userProceeded) {
                            btnSave.disabled = false;
                            btnSave.innerHTML = originalBtnText;
                            return; // Halt save
                        }
                    }
                } catch (err) {
                    console.error("Pre-validation hook failed:", err);
                }

                const getMultiSelect = (id) => {
                    const container = newForm.querySelector(`#${id}_container`);
                    if (container) {
                        return Array.from(container.querySelectorAll('input[type="checkbox"]:checked'))
                            .map(cb => cb.value)
                            .join(', ');
                    }
                    const el = newForm.querySelector(`#${id}`);
                    if (!el) return '';
                    return Array.from(el.selectedOptions).map(o => o.value).join(', ');
                };

                const pwdIdToUse = formData.get('pwd_id') || '';
                let photoPathFieldValue = '';

                // Upload photo if a file is selected
                if (currentCroppedBlob) {
                    const fd = new FormData();
                    fd.append('file', currentCroppedBlob, currentCroppedFilename);
                    try {
                        const uploadRes = await fetch(`/api/members/${encodeURIComponent(pwdIdToUse)}/upload`, {
                            method: 'POST',
                            body: fd
                        });
                        if (uploadRes.ok) {
                            const uploadData = await uploadRes.json();
                            if (uploadData.status === 'success') {
                                photoPathFieldValue = uploadData.photo_path;
                            }
                        } else {
                            console.warn("Photo upload failed, proceeding with member save...");
                        }
                    } catch (uploadErr) {
                        console.error("Upload error:", uploadErr);
                    }
                }

                // Build JSON payload matching MemberSaveRequest Pydantic model exactly.
                // The backend only accepts JSON, not FormData.
                const payload = {
                    pwd_id: pwdIdToUse,
                    first_name: formData.get('first_name') || '',
                    middle_name: formData.get('middle_name') || '',
                    last_name: formData.get('last_name') || '',
                    suffix: formData.get('suffix') || '',
                    birth_date: formData.get('birth_date') || '',
                    sex: formData.get('sex') || '',
                    civil_status: formData.get('civil_status') || '',
                    blood_type: formData.get('blood_type') || '',
                    disability_cats: getMultiSelect('disability_cats'),
                    mobility_status: formData.get('mobility_status') || '',
                    remarks_notes: formData.get('remarks_notes') || '',
                    disability_context: formData.get('disability_context') || '',
                    barangay: formData.get('barangay') || '',
                    house_address: formData.get('house_address') || '',
                    skills: getMultiSelect('skills'),
                    membership_status: formData.get('membership_status') || 'Active',
                    status_effective_date: formData.get('status_effective_date') || '',
                    education: formData.get('education') || '',
                    org_scope: formData.get('org_scope') || '',
                    org_position: formData.get('org_position') || '',
                    guardian_name: formData.get('guardian_name') || '',
                    guardian_rel: formData.get('guardian_rel') || '',
                    guardian_contact: formData.get('guardian_contact') || '',
                    member_contact: formData.get('member_contact') || '',
                    member_email: formData.get('member_email') || '',
                    voter_status: formData.get('voter_status') || '',
                    photo_path: photoPathFieldValue,
                    is_update: isUpdate,
                    original_id: originalId
                };

                const performSave = async () => {
                    try {
                        const res = await fetch('/api/members', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(payload)
                        });

                        if (res.ok) {
                            announceToScreenReader(`Member ${isUpdate ? 'updated' : 'registered'} successfully.`);
                            showToast(`Member safely ${isUpdate ? 'updated' : 'registered'}!`, 'success');

                            // Clean up form state
                            newForm.reset();
                            document.getElementById('is_update').value = 'false';
                            document.getElementById('original_id').value = '';
                            if (nameDisplay) nameDisplay.textContent = "No file chosen";
                            const preview = document.getElementById('photo-preview');
                            if (preview) preview.src = "/api/files/placeholder";
                            currentCroppedBlob = null;
                            currentCroppedFilename = "";

                            // In edit/update mode, return user back to Records Search tab
                            if (isUpdate) {
                                const recLink = document.querySelector('.nav-links button[id="nav-records"]');
                                if (recLink) {
                                    recLink.click();
                                } else {
                                    window.loadView('records', 'Records Search');
                                }
                            }
                        } else {
                            let errMsg = 'Validation failed on the server.';
                            try {
                                const err = await res.json();
                                if (typeof err.detail === 'string') {
                                    errMsg = err.detail;
                                } else if (Array.isArray(err.detail)) {
                                    // FastAPI validation errors are an array of {loc, msg, type}
                                    errMsg = err.detail.map(d => `${d.loc?.join('.')} — ${d.msg}`).join('; ');
                                }
                            } catch (_) { }
                            showToast('Error saving record: ' + errMsg, 'error');
                            announceToScreenReader('Form submission failed: ' + errMsg);
                        }
                    } catch (err) {
                        console.error("Submit error:", err);
                        showToast("Network error. Is the server running?", 'error');
                    } finally {
                        btnSave.disabled = false;
                        btnSave.innerHTML = originalBtnText;
                    }
                };

                if (isUpdate) {
                    import('./auth.js').then(m => {
                        m.AuthController.requestActionAuth('require_pin_update', performSave, "Profile Update");
                    });
                } else {
                    performSave();
                }
            } catch (err) {
                console.error("Outer submit error:", err);
                showToast("Network error. Is the server running?", 'error');
                btnSave.disabled = false;
                btnSave.innerHTML = originalBtnText;
            }
        });

        // Cancel button: Resets form and returns to Records tab if in edit mode
        const btnCancel = document.getElementById('btn-cancel');
        if (btnCancel) {
            btnCancel.addEventListener('click', () => {
                const isUpdate = document.getElementById('is_update')?.value === 'true';

                newForm.reset();
                document.getElementById('is_update').value = "false";
                document.getElementById('original_id').value = "";
                if (nameDisplay) nameDisplay.textContent = "No file chosen";
                const preview = document.getElementById('photo-preview');
                if (preview) preview.src = "/api/files/placeholder";
                currentCroppedBlob = null;
                currentCroppedFilename = "";
                // Clear any residual validation styling
                newForm.querySelectorAll('.custom-val-error').forEach(e => e.remove());
                newForm.querySelectorAll('.error-border').forEach(e => {
                    e.classList.remove('error-border');
                    e.removeAttribute('aria-invalid');
                });

                if (isUpdate) {
                    announceToScreenReader("Editing cancelled. Returning to Records Search.");
                    const recLink = document.querySelector('.nav-links button[id="nav-records"]');
                    if (recLink) {
                        recLink.click();
                    } else {
                        window.loadView('records', 'Records Search');
                    }
                } else {
                    announceToScreenReader("Form cleared.");
                }
            });
        }
    } catch (e) {
        console.error("Failed to load constants for registration", e);
    }
}

// ==========================================
// PHASE 3: IDENTITY & ID VALIDATION MODALS
// ==========================================

window.showIdentityMatchModal = function (matches, onProceed, onCancel) {
    const modal = document.getElementById("modal-identity-match");
    const tbody = document.getElementById("identity-match-tbody");
    const btnProceed = document.getElementById("btn-match-proceed");
    const btnCancel = document.getElementById("btn-match-cancel");

    if (!modal || !tbody) return;

    tbody.innerHTML = "";
    matches.forEach(m => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${m[0]}</td>
            <td>${m[1]} ${m[2]}</td>
            <td>${m[3] || "N/A"}</td>
            <td style="text-align: center;">
                <button type="button" class="btn-secondary btn-sm btn-view-profile" data-id="${m[0]}">View Profile</button>
            </td>
        `;
        const btn = tr.querySelector('.btn-view-profile');
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            window.viewMemberInRecords(m[0]);
        });
        tbody.appendChild(tr);
    });

    let resolved = false;

    btnProceed.onclick = (e) => {
        e.preventDefault();
        resolved = true;
        modal.close();
        onProceed();
    };
    btnCancel.onclick = (e) => {
        e.preventDefault();
        resolved = true;
        modal.close();
        onCancel();
    };

    modal.onclose = () => {
        if (!resolved) {
            resolved = true;
            if (onCancel) onCancel();
        }
    };
    modal.showModal();
};

window.viewMemberInRecords = async function (pwdId) {
    const matchModal = document.getElementById("modal-identity-match");
    if (matchModal) {
        matchModal.close();
    }
    const phoneModal = document.getElementById("modal-phone-match");
    if (phoneModal) {
        phoneModal.close();
    }
    if (typeof window.openMember360 === 'function') {
        await window.openMember360(pwdId);
    } else {
        showToast("Error: Profile viewer not loaded.", "error");
    }
};

window.showPhoneMatchModal = function (matches, onProceed, onCancel) {
    const modal = document.getElementById("modal-phone-match");
    const tbody = document.getElementById("phone-match-tbody");
    const btnProceed = document.getElementById("btn-phone-match-proceed");
    const btnCancel = document.getElementById("btn-phone-match-cancel");

    if (!modal || !tbody) return;

    tbody.innerHTML = "";
    matches.forEach(m => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${m[0]}</td>
            <td>${m[1]} ${m[2]}</td>
            <td>${m[3] || "N/A"}</td>
            <td style="text-align: center;">
                <button type="button" class="btn-secondary btn-sm btn-view-phone-match" data-id="${m[0]}">View Profile</button>
            </td>
        `;
        const btn = tr.querySelector('.btn-view-phone-match');
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            window.viewMemberInRecords(m[0]);
        });
        tbody.appendChild(tr);
    });

    let resolved = false;

    btnProceed.onclick = (e) => {
        e.preventDefault();
        resolved = true;
        modal.close();
        onProceed();
    };
    btnCancel.onclick = (e) => {
        e.preventDefault();
        resolved = true;
        modal.close();
        onCancel();
    };

    modal.onclose = () => {
        if (!resolved) {
            resolved = true;
            if (onCancel) onCancel();
        }
    };
    modal.showModal();
};

window.showIDWarningModal = function ({ type, pwdId, otherName, originalId, onConfirm, onCancel }) {
    const modal = document.getElementById("modal-id-warning");
    const header = document.getElementById("id-warning-header");
    const title = document.getElementById("id-warning-title");
    const body = document.getElementById("id-warning-body");
    const footer = document.getElementById("id-warning-footer");

    if (!modal) return;
    footer.innerHTML = "";

    if (type === "CONFLICT") {
        header.style.background = "#fef2f2";
        header.style.color = "#991b1b";
        title.textContent = "⚠️ ID Conflict Detected";
        body.innerHTML = `
            <p>The PWD ID <strong>${pwdId}</strong> is already assigned to:</p>
            <h4 style="margin: 15px 0; font-size: 1.4rem;">${otherName}</h4>
            <p style="color: #64748b; font-size: 0.9em;">You cannot assign the same ID to two different members. Please verify the ID Number.</p>
        `;
        const btnOk = document.createElement("button");
        btnOk.className = "btn-primary";
        btnOk.textContent = "I will fix it";
        let resolved = false;

        btnOk.onclick = (e) => {
            e.preventDefault();
            resolved = true;
            modal.close();
            if (onCancel) onCancel();
        };

        modal.onclose = () => {
            if (!resolved) {
                resolved = true;
                if (onCancel) onCancel();
            }
        };

        footer.appendChild(btnOk);
    } else if (type === "MIGRATION") {
        header.style.background = "#f0f9ff";
        header.style.color = "#075985";
        title.textContent = "🔄 ID Migration Warning";
        body.innerHTML = `
            <p>You are changing the PWD ID from:</p>
            <p><code>${originalId}</code> &rarr; <code>${pwdId}</code></p>
            <div style="background: #fffbeb; padding: 12px; border-radius: 6px; border: 1px solid #fde68a; margin-top: 15px; font-size: 0.9rem; text-align: left;">
                <strong>Note:</strong> Existing attendance/service history linked to this member will be transferred to the new ID as part of the database transaction.
            </div>
            <p style="margin-top: 15px;">Proceed with this ID migration?</p>
        `;

        let resolved = false;
        const btnProceed = document.createElement("button");
        btnProceed.className = "btn-primary";
        btnProceed.textContent = "Yes, Migrate ID";
        btnProceed.onclick = (e) => {
            e.preventDefault();
            resolved = true;
            modal.close();
            onConfirm();
        };

        const btnCancel = document.createElement("button");
        btnCancel.className = "btn-secondary";
        btnCancel.textContent = "Cancel";
        btnCancel.onclick = (e) => {
            e.preventDefault();
            resolved = true;
            modal.close();
            onCancel();
        };

        modal.onclose = () => {
            if (!resolved) {
                resolved = true;
                if (onCancel) onCancel();
            }
        };

        footer.appendChild(btnCancel);
        footer.appendChild(btnProceed);
    }

    modal.showModal();
};
