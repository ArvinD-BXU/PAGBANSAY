import { announceToScreenReader } from '../utils/helpers.js';

/**
 * Recreating the wxPython keyboard efficiency within the browser.
 * While accesskey attributes handle a lot natively, global listeners
 * ensure cross-browser consistency for power users.
 */
export function setupGlobalShortcuts() {
    document.addEventListener('keydown', (e) => {
        // Only react to a PLAIN Alt+<key> press - Alt held down with nothing
        // else. Without the Ctrl/Shift/Meta checks below, a shortcut from a
        // completely different, unrelated program - e.g. Ctrl+Alt+S, commonly
        // used by screenshot tools - would still match here too, since it
        // also holds down Alt+S. That silently triggered Save/Register (or
        // Update/Settings/Cancel/Search) any time the user pressed their own
        // software's shortcut while this app happened to be focused.
        if (!e.altKey || e.ctrlKey || e.shiftKey || e.metaKey) return;

        const key = e.key.toLowerCase();

        if (key === 's' || key === 'u') { // Save / Update
            const btn = document.getElementById('btn-save');
            if (btn) { e.preventDefault(); btn.click(); }
        }
        else if (key === 'c') { // Settings Tab
            const btn = document.getElementById('nav-settings');
            if (btn) { e.preventDefault(); btn.click(); }
        }
        else if (key === 'x') { // Cancel / Clear Form
            const btn = document.getElementById('btn-cancel');
            if (btn) { e.preventDefault(); btn.click(); }
        }
        else if (key === 'f') { // Search/Filter
            const btn = document.getElementById('btn-search');
            if (btn) { e.preventDefault(); btn.click(); }
        }
    });

    // F6 / Shift+F6 pane navigation (specifically for Programs tab 3-lane layout)
    document.addEventListener('keydown', (e) => {
        if (e.key === 'F6') {
            e.preventDefault();

            // Define the lanes we want to jump between
            const lanes = Array.from(document.querySelectorAll('.lane'));
            if (lanes.length === 0) return; // Not on the programs view

            // Find currently focused element, or default to document.body
            const currentFocus = document.activeElement;

            // Determine which lane currently contains focus
            let currentLaneIndex = -1;
            for (let i = 0; i < lanes.length; i++) {
                if (lanes[i] === currentFocus || lanes[i].contains(currentFocus)) {
                    currentLaneIndex = i;
                    break;
                }
            }

            let nextIndex = 0;
            if (e.shiftKey) {
                // Navigate backwards
                nextIndex = currentLaneIndex > 0 ? currentLaneIndex - 1 : lanes.length - 1;
            } else {
                // Navigate forwards
                nextIndex = currentLaneIndex < lanes.length - 1 && currentLaneIndex !== -1 ? currentLaneIndex + 1 : 0;
            }

            // Focus the new lane
            lanes[nextIndex].focus();

            // Announce lane change for screen readers
            const laneName = lanes[nextIndex].getAttribute('aria-label') ||
                (lanes[nextIndex].querySelector('h4') ? lanes[nextIndex].querySelector('h4').textContent : 'Pane');
            announceToScreenReader(`Navigated to ${laneName}`);
        }

        // --- STRICT FOCUS TRAP FOR LANES (Analytics & Programs) ---
        // If the user uses Tab while inside a lane, they should loop within that lane.
        // They MUST use F6 to escape the lane natively.
        if (e.key === 'Tab') {
            const currentFocus = document.activeElement;
            const activeLane = currentFocus.closest('.lane');

            if (activeLane) {
                // Find all focusable elements inside this specific lane
                const focusableSelectors = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
                const focusableElements = Array.from(activeLane.querySelectorAll(focusableSelectors))
                    .filter(el => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true' && el.offsetParent !== null && !el.closest('[inert]'));

                if (focusableElements.length > 0) {
                    const firstElement = focusableElements[0];
                    const lastElement = focusableElements[focusableElements.length - 1];

                    if (e.shiftKey) { // Shift+Tab
                        // If we are on the first element (or the lane itself), wrap to the bottom
                        if (currentFocus === firstElement || currentFocus === activeLane) {
                            e.preventDefault();
                            lastElement.focus();
                        }
                    } else { // Tab
                        // If we are on the last element, wrap to the top
                        if (currentFocus === lastElement) {
                            e.preventDefault();
                            firstElement.focus();
                        }
                    }
                }
            }
        }

        // --- ARROW KEY NAVIGATION FOR NVDA FOCUS MODE ---
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const currentFocus = document.activeElement;
            if (currentFocus) {
                if (currentFocus.classList.contains('list-item')) {
                    e.preventDefault();
                    const listbox = currentFocus.closest('[role="listbox"]');
                    if (listbox) {
                        const items = Array.from(listbox.querySelectorAll('.list-item')).filter(el => el.style.display !== 'none');
                        const currentIndex = items.indexOf(currentFocus);
                        let nextIndex = currentIndex;

                        if (e.key === 'ArrowDown' && currentIndex < items.length - 1) {
                            nextIndex = currentIndex + 1;
                        } else if (e.key === 'ArrowUp' && currentIndex > 0) {
                            nextIndex = currentIndex - 1;
                        }

                        if (nextIndex !== currentIndex && nextIndex >= 0) {
                            items[nextIndex].focus();
                        }
                    }
                } else if (currentFocus.classList.contains('lane') || currentFocus.tagName === 'INPUT') {
                    if (e.key === 'ArrowDown') {
                        const lane = currentFocus.closest('.lane') || currentFocus;
                        const listbox = lane.querySelector('[role="listbox"]');
                        if (listbox) {
                            const firstItem = Array.from(listbox.querySelectorAll('.list-item')).find(el => el.style.display !== 'none');
                            if (firstItem) {
                                e.preventDefault();
                                firstItem.focus();
                            }
                        }
                    }
                }
            }
        }
    });
}
