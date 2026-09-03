import { announceToScreenReader } from '../utils/helpers.js';

/**
 * 10,000,000% ARIA Compliant Global Modal Interceptor
 * Overrides native dialog behavior to guarantee focus trap, Esc closing, and ARIA attributes
 * across the entire application automatically without touching individual views.
 */
export function initGlobalModalAccessibility() {
    const originalShowModal = HTMLDialogElement.prototype.showModal;
    const originalClose = HTMLDialogElement.prototype.close;

    // Tracks dialogs in the order they were opened, so we always know which
    // one is actually on top when more than one is open at once (e.g. a
    // drilldown opened from within another dialog). DOM order alone doesn't
    // tell us this, since showModal() doesn't move an element in the HTML.
    const openDialogStack = [];

    HTMLDialogElement.prototype.showModal = function () {
        // Only one dialog should ever be open at once. If another dialog is
        // still open when a new one is shown, close it first — this WebView
        // doesn't reliably block clicks on background dialogs, so without
        // this guard a second dialog can stack on top of one that never
        // actually closed, leaving both "open" underneath each other.
        [...openDialogStack].forEach((openDialog) => {
            if (openDialog !== this && openDialog.open) {
                // Skip the normal trigger-refocus for this one — focus is
                // about to move into the dialog we're opening instead.
                openDialog._triggerElement = null;
                openDialog.close();
            }
        });

        // Record the element that triggered the modal for graceful focus return
        this._triggerElement = document.activeElement;

        // Automatically inject ARIA attributes required by strict screen readers
        if (!this.hasAttribute('aria-modal')) this.setAttribute('aria-modal', 'true');
        if (!this.hasAttribute('role')) this.setAttribute('role', 'dialog');

        originalShowModal.apply(this, arguments);

        const stackIndex = openDialogStack.indexOf(this);
        if (stackIndex !== -1) openDialogStack.splice(stackIndex, 1);
        openDialogStack.push(this);

        // Announce explicitly to NVDA/JAWS
        announceToScreenReader((this.getAttribute('aria-label') || this.querySelector('h1, h2, h3, h4')?.textContent || 'Dialog') + ' opened.');
    };

    HTMLDialogElement.prototype.close = function () {
        originalClose.apply(this, arguments);

        const stackIndex = openDialogStack.indexOf(this);
        if (stackIndex !== -1) openDialogStack.splice(stackIndex, 1);

        // Graceful focus return
        if (this._triggerElement && document.body.contains(this._triggerElement)) {
            // Slight timeout to let DOM settle after close
            setTimeout(() => {
                this._triggerElement.focus();
                this._triggerElement = null;
            }, 10);
        }
    };

    // Global explicitly managed explicit Focus Trapping and Esc Key listener
    document.addEventListener('keydown', (e) => {
        const activeDialog = openDialogStack[openDialogStack.length - 1];
        if (!activeDialog || !activeDialog.open) return;

        // Guaranteed ESC key functionality to close active modals
        if (e.key === 'Escape') {
            e.preventDefault();
            activeDialog.close();
        }

        // Strict Focus Trap for Tab navigation inside the active modal
        if (e.key === 'Tab') {
            // Note: 'summary' is included because <summary> elements (used by
            // <details> disclosures like "View technical calculation details")
            // are natively keyboard-focusable in every browser without needing
            // tabindex — omitting it here meant the trap never recognized them
            // as part of the dialog, letting Tab silently escape to whatever's
            // next in the page's native tab order.
            const focusableSelectors = 'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
            const focusableElements = Array.from(activeDialog.querySelectorAll(focusableSelectors))
                .filter(el => !el.hasAttribute('disabled') && el.offsetParent !== null && window.getComputedStyle(el).display !== 'none');

            if (focusableElements.length > 0) {
                const firstElement = focusableElements[0];
                const lastElement = focusableElements[focusableElements.length - 1];

                if (e.shiftKey) { // Shift+Tab
                    if (document.activeElement === firstElement || document.activeElement === activeDialog) {
                        e.preventDefault();
                        lastElement.focus();
                    }
                } else { // Tab
                    if (document.activeElement === lastElement) {
                        e.preventDefault();
                        firstElement.focus();
                    }
                }
            } else {
                e.preventDefault(); // Trap completely if nothing focusable
            }
        }
    });

    // Global listener for closing active modals safely
    document.addEventListener('click', (e) => {
        const closeBtn = e.target.closest('.modal-close');
        if (closeBtn) {
            e.preventDefault();
            const dialog = closeBtn.closest('dialog');
            if (dialog && dialog.open) {
                dialog.close();
            }
        }
    });
}

/**
 * Validates a form dynamically, adding ARIA live error messages under failing inputs.
 * Returns true if valid, false if there are errors.
 */
export function validateFormAccessible(formElement) {
    let isValid = true;
    const errors = []; // Phase C addition

    // Clear previously injected errors
    formElement.querySelectorAll('.custom-val-error').forEach(e => e.remove());
    formElement.querySelectorAll('.error-border').forEach(e => {
        e.classList.remove('error-border');
        e.removeAttribute('aria-invalid');
    });

    const errorSummary = formElement.querySelector('#form-error-summary');
    const errorList = formElement.querySelector('#form-error-list');
    if (errorSummary) errorSummary.style.display = 'none';
    if (errorList) errorList.innerHTML = '';

    // Find all required fields
    const requiredFields = formElement.querySelectorAll('[required]');
    let firstErrorField = null;

    requiredFields.forEach(field => {
        if (!field.value || field.value.trim() === '') {
            isValid = false;

            // Extract label text for the error
            const label = formElement.querySelector(`label[for="${field.id}"]`);
            const fieldName = label ? label.innerText.replace('*', '').trim() : 'This field';
            
            errors.push({ id: field.id, name: fieldName }); // Phase C

            // Visually highlight input
            field.classList.add('error-border');
            field.setAttribute('aria-invalid', 'true');

            // Inject custom error message below input
            const errorSpan = document.createElement('span');
            errorSpan.className = 'custom-val-error';
            errorSpan.style.color = 'var(--color-danger, #B91C1C)'; // AA-safe red (6.5:1 vs white)
            errorSpan.style.fontSize = '0.85em';
            errorSpan.style.marginTop = '4px';
            errorSpan.style.display = 'block';
            errorSpan.style.fontWeight = '500';
            errorSpan.setAttribute('aria-live', 'assertive');
            errorSpan.innerText = `⚠️ ${fieldName} is required.`;

            // Insert into the wrapper
            const parentGroup = field.closest('.input-group') || field.parentElement;
            parentGroup.appendChild(errorSpan);

            // Link error to input for screen readers
            const existingDesc = field.getAttribute('aria-describedby') || '';
            const errorId = `error-${field.id}`;
            errorSpan.id = errorId;
            if (!existingDesc.includes(errorId)) {
                field.setAttribute('aria-describedby', `${existingDesc} ${errorId}`.trim());
            }

            if (!firstErrorField) firstErrorField = field;
        }
    });

    // Phase C Error Summary Builder
    if (!isValid && errorSummary && errorList) {
        errorSummary.style.display = 'block';
        
        errors.forEach(err => {
            const li = document.createElement('li');
            li.style.marginBottom = '4px';
            const a = document.createElement('a');
            a.href = `#${err.id}`;
            a.textContent = `${err.name} is required.`;
            a.style.color = '#b91c1c';
            a.style.textDecoration = 'underline';
            a.style.cursor = 'pointer';
            a.addEventListener('click', (e) => {
                e.preventDefault();
                document.getElementById(err.id)?.focus();
            });
            li.appendChild(a);
            errorList.appendChild(li);
        });
        
        errorSummary.focus(); // Shift focus to the error summary as per standard a11y practices
        announceToScreenReader(`Form submission failed with ${errors.length} errors. Please review the error summary at the top of the form.`);
    } else if (firstErrorField) {
        firstErrorField.focus();
        announceToScreenReader("Form submission failed. Please correct the highlighted errors.");
    }

    return isValid;
}

/**
 * Displays a non-blocking toast notification.
 */
export function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    // Auto-announce to screen reader
    announceToScreenReader(message);

    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.innerHTML = `
        <span class="toast-message">${message}</span>
        <button class="toast-close" aria-label="Close notification">×</button>
    `;
    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('show');
    }, 10);

    const dismiss = () => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400); // Wait for transition
    };

    toast.querySelector('.toast-close').addEventListener('click', dismiss);
    setTimeout(dismiss, 5000); // 5 sec lingering
}
