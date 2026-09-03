/**
 * Utility to calculate age from a date string and update the UI badge.
 */
export function calculateAge(birthDateStr) {
    const badge = document.getElementById('age-badge');
    if (!badge || !birthDateStr) {
        if (badge) badge.classList.add('sr-only');
        return;
    }

    const birthDate = new Date(birthDateStr);
    const today = new Date();

    if (isNaN(birthDate.getTime())) {
        badge.classList.add('sr-only');
        return;
    }

    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        age--;
    }

    if (age >= 0 && age < 150) {
        badge.textContent = `${age} years old`;
        badge.classList.remove('sr-only');
        badge.style.display = 'inline-block';
        badge.style.marginTop = '8px';
        badge.style.fontSize = '0.85em';
        badge.style.color = 'var(--color-primary)';
        badge.style.fontWeight = '600';
    } else {
        badge.classList.add('sr-only');
    }
}

/**
 * Handles the logic for the three-segment birth date input.
 * Includes auto-tabbing and synchronization with the hidden birth_date field.
 */
export function initDateInputHandlers() {
    const monthInput = document.getElementById('birth_month');
    const dayInput = document.getElementById('birth_day');
    const yearInput = document.getElementById('birth_year');
    const hiddenInput = document.getElementById('birth_date');

    if (!monthInput || !dayInput || !yearInput || !hiddenInput) return;

    const syncDate = () => {
        const mm = monthInput.value.padStart(2, '0');
        const dd = dayInput.value.padStart(2, '0');
        const yyyy = yearInput.value;

        if (mm && dd && yyyy && yyyy.length === 4) {
            const dateStr = `${yyyy}-${mm}-${dd}`;
            hiddenInput.value = dateStr;

            // Real-time calendar validation: catches impossible dates (Apr 31,
            // Feb 30, etc.) the instant all three segments are filled in,
            // instead of waiting for the user to attempt Save. This also
            // prevents the age badge below from showing an age computed from
            // a silently "rolled over" date - new Date('2020-04-31') quietly
            // becomes May 1st with no indication anything was wrong, so we
            // must validate BEFORE trusting the date for the age calculation.
            const liveValidation = validateBirthDateInputs({ updateUi: true });
            if (liveValidation.valid) {
                calculateAge(dateStr);
            } else {
                // Hide the age badge rather than show an age derived from an
                // invalid, silently-corrected date.
                calculateAge('');
            }
        } else {
            hiddenInput.value = "";
            // Clear any previously shown error while the date is still
            // incomplete, so a stale "invalid date" message doesn't linger
            // while the user is still correcting a prior mistake.
            const container = monthInput.closest('.date-input-container');
            if (container) {
                container.classList.remove('error-border');
                const existingError = document.getElementById('birth-date-error');
                if (existingError) existingError.remove();
            }
            calculateAge('');
        }
    };

    const handleAutoTab = (current, next, length) => {
        current.addEventListener('input', (e) => {
            // Remove non-numeric characters
            let val = current.value.replace(/\D/g, '');
            current.value = val;

            if (val.length >= length && next) {
                // Wrap in setTimeout to ensure browser event loop finishes the input event before jumping focus
                setTimeout(() => {
                    next.focus();
                    next.select();
                }, 10);
            }
            syncDate();
        });

        current.addEventListener('keydown', (e) => {
            // Handle backspace to go to previous field
            if (e.key === 'Backspace' && current.value === '') {
                const prev = current === dayInput ? monthInput : (current === yearInput ? dayInput : null);
                if (prev) {
                    prev.focus();
                }
            }
        });
    };

    handleAutoTab(monthInput, dayInput, 2);
    handleAutoTab(dayInput, yearInput, 2);
    handleAutoTab(yearInput, null, 4);

    // Prevent non-numeric entry on keydown for immediate feedback
    [monthInput, dayInput, yearInput].forEach(el => {
        el.addEventListener('keypress', (e) => {
            if (!/[0-9]/.test(e.key)) {
                e.preventDefault();
            }
        });
    });
}

/**
 * Validates the three-segment birth date input (month/day/year) as a real,
 * non-future calendar date. Mirrors the backend check in api/models.py so the
 * user gets the same feedback in the browser before the request is ever sent.
 *
 * @param {Object} [options]
 * @param {boolean} [options.updateUi=false] - When true, adds an error border
 *   and inline message under the date fields (same visual pattern used for
 *   the disability-category group above).
 * @returns {{valid: boolean, message: string}}
 */
export function validateBirthDateInputs({ updateUi = false } = {}) {
    const monthInput = document.getElementById('birth_month');
    const dayInput = document.getElementById('birth_day');
    const yearInput = document.getElementById('birth_year');
    const hiddenInput = document.getElementById('birth_date');
    const container = document.getElementById('birth_date') && monthInput
        ? monthInput.closest('.date-input-container')
        : null;

    const clearError = () => {
        if (!container) return;
        container.classList.remove('error-border');
        const existing = document.getElementById('birth-date-error');
        if (existing) existing.remove();
    };

    const showError = (message) => {
        if (!updateUi || !container) return;
        container.classList.add('error-border');
        let error = document.getElementById('birth-date-error');
        if (!error) {
            error = document.createElement('span');
            error.id = 'birth-date-error';
            error.className = 'custom-val-error';
            error.style.color = 'var(--color-danger, #B91C1C)';
            error.style.fontSize = '0.85em';
            error.style.marginTop = '4px';
            error.style.display = 'block';
            error.style.fontWeight = '500';
            error.setAttribute('role', 'alert');
            container.parentElement.appendChild(error);
        }
        error.textContent = `\u26A0\uFE0F ${message}`;
    };

    if (!monthInput || !dayInput || !yearInput || !hiddenInput) {
        // Fields not present on this view - nothing to validate.
        return { valid: true, message: '' };
    }

    const mm = monthInput.value.trim();
    const dd = dayInput.value.trim();
    const yyyy = yearInput.value.trim();

    if (!mm || !dd || !yyyy || yyyy.length !== 4) {
        const message = 'Birth Date is required. Please complete Month, Day, and Year.';
        showError(message);
        return { valid: false, message };
    }

    const month = parseInt(mm, 10);
    const day = parseInt(dd, 10);
    const year = parseInt(yyyy, 10);
    const date = new Date(year, month - 1, day);
    const isRealDate = date.getFullYear() === year
        && date.getMonth() === month - 1
        && date.getDate() === day;

    if (!isRealDate) {
        const message = 'Birth Date must be a real calendar date.';
        showError(message);
        return { valid: false, message };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date > today) {
        const message = 'Birth Date cannot be in the future.';
        showError(message);
        return { valid: false, message };
    }

    clearError();
    return { valid: true, message: '' };
}

export function populateSelect(id, items, defaultText) {
    const select = document.getElementById(id);
    if (!select) return;

    // Keep the first option if it's a placeholder
    const firstOption = (select.options.length > 0 && !select.multiple) ? select.options[0].outerHTML : (select.multiple ? '' : `<option value="">Select ${defaultText}...</option>`);

    // Create new options
    const optionsHtml = items.map(item => `<option value="${item}">${item}</option>`).join('');
    select.innerHTML = firstOption + optionsHtml;
}

/**
 * Renders a grid of checkboxes for multi-selection.
 * Replaces the unreliable legacy listbox.
 */
export function renderCheckboxGrid(containerId, items, name) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = items.map((item, idx) => {
        const itemId = `${name}_${idx}`;
        return `
            <label class="checkbox-item" for="${itemId}">
                <input type="checkbox" id="${itemId}" name="${name}" value="${item}">
                <span>${item}</span>
            </label>
        `;
    }).join('');

    // Style toggle logic
    container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.addEventListener('change', (e) => {
            const label = e.target.closest('.checkbox-item');
            if (e.target.checked) {
                label.classList.add('checked');
            } else {
                label.classList.remove('checked');
            }
        });
    });
}

export function announceToScreenReader(message) {
    const announcer = document.getElementById('status-bar') || document.createElement('div');
    if (!announcer.id) {
        // Fallback if footer missing
        announcer.className = 'sr-only';
        announcer.setAttribute('aria-live', 'assertive');
        document.body.appendChild(announcer);
    }
    announcer.textContent = message;

    // Clear out after a moment to allow future identical announcements
    if (announcer.id !== 'status-bar') setTimeout(() => announcer.remove(), 2000);
}

/**
 * Progressively renders a list into a container in chunks, yielding the main
 * thread between chunks to prevent freezing.
 *
 * Supports two calling styles:
 *   1. renderChunked(container, htmlStrings[], chunkSize, onComplete)
 *      – Legacy: accepts an array of pre-built HTML strings.
 *   2. renderChunked(container, dataItems[], chunkSize, onComplete, builderFn)
 *      – Preferred: accepts raw data items and builds HTML incrementally
 *        per chunk, so the main thread is never blocked by a large .map().
 *
 * Returns a cancellation token: { cancel() }
 * Call token.cancel() before starting a new render to abort the current one.
 *
 * @param {HTMLElement} container
 * @param {any[]} items          - Raw data or pre-built HTML strings.
 * @param {number} [chunkSize=80]
 * @param {Function} [onComplete]
 * @param {Function} [builderFn] - Optional: (item) => htmlString
 * @returns {{ cancel: Function }}
 */
/**
 * Progressively renders a list into a container in chunks, yielding the main
 * thread between chunks to prevent freezing.
 *
 * Supports two calling styles:
 *   1. renderChunked(container, htmlStrings[], chunkSize, onComplete)
 *      – Legacy: accepts an array of pre-built HTML strings.
 *   2. renderChunked(container, dataItems[], chunkSize, onComplete, builderFn)
 *      – Preferred: accepts raw data items and builds HTML incrementally
 *        per chunk, so the main thread is never blocked by a large .map().
 *
 * Returns a cancellation token: { cancel() }
 * Call token.cancel() before starting a new render to abort the current one.
 *
 * @param {HTMLElement} container
 * @param {any[]} items          - Raw data or pre-built HTML strings.
 * @param {number} [chunkSize=80]
 * @param {Function} [onComplete]
 * @param {Function} [builderFn] - Optional: (item) => htmlString
 * @returns {{ cancel: Function }}
 */
export function renderChunked(container, items, chunkSize = 80, onComplete, builderFn) {
    container.innerHTML = ''; // Clear previous content
    let index = 0;
    let cancelled = false;

    // Accessibility Shielding: Hide from Screen Readers while rendering to prevent lag
    setListBusy(container, true);

    const token = {
        cancel() { cancelled = true; }
    };

    function renderNextChunk() {
        if (cancelled) return;

        const fragment = document.createDocumentFragment();
        const end = Math.min(index + chunkSize, items.length);
        const temp = document.createElement('div');

        for (let i = index; i < end; i++) {
            // Build HTML now, per-item, inside the chunk loop
            const html = builderFn ? builderFn(items[i]) : items[i];
            temp.innerHTML = html;
            while (temp.firstChild) {
                fragment.appendChild(temp.firstChild);
            }
        }
        container.appendChild(fragment);
        index = end;

        if (index < items.length) {
            // Yield to the main thread before rendering the next chunk
            setTimeout(renderNextChunk, 0);
        } else {
            // Unshield and announce once complete
            setListBusy(container, false);
            if (onComplete) onComplete();
        }
    }

    if (items.length === 0) {
        setListBusy(container, false);
        if (onComplete) onComplete();
        return token;
    }
    renderNextChunk();
    return token;
}

/**
 * Creates a debounced version of a function.
 * @param {Function} fn - The function to debounce.
 * @param {number} delay - Delay in milliseconds.
 * @returns {Function}
 */
export function debounce(fn, delay = 300) {
    let timer;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
}

/**
 * Sets aria-busy and aria-hidden on a list container to manage screen reader performance during loading.
 * @param {HTMLElement|string} containerOrId - The container element or its ID.
 * @param {boolean} busy - Whether the list is currently loading.
 */
export function setListBusy(containerOrId, busy) {
    const el = typeof containerOrId === 'string'
        ? document.getElementById(containerOrId)
        : containerOrId;
    if (!el) return;
    el.setAttribute('aria-busy', busy ? 'true' : 'false');

    // Accessibility Shielding: Hide the entire container from screen readers while building
    // to prevent NVDA from trying to parse thousands of rapid row injections.
    el.setAttribute('aria-hidden', busy ? 'true' : 'false');
}
