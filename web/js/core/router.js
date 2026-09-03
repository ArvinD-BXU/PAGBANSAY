import { AppState } from './state.js';
import { announceToScreenReader } from '../utils/helpers.js';

export function initNavigation() {
    const navButtons = document.querySelectorAll('.nav-btn');
    navButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            // Manage visual state
            navButtons.forEach(b => {
                b.classList.remove('active');
                b.setAttribute('aria-current', 'false');
            });

            e.currentTarget.classList.add('active');
            e.currentTarget.setAttribute('aria-current', 'page'); // A11y helper

            const viewId = e.currentTarget.id.replace('nav-', '');
            const title = e.currentTarget.textContent.trim();
            loadView(viewId, title);
        });
    });
}

/** 
 * Single Page Application router. 
 * Fetches the HTML templates and injects them seamlessly.
 */
export async function loadView(viewId, title) {
    if (AppState.currentView === viewId) return;

    const container = document.getElementById('view-container');
    const titleEl = document.getElementById('current-view-title');

    titleEl.textContent = title;

    try {
        const response = await fetch(`/views/${viewId}.html`);
        if (!response.ok) throw new Error('Template missing');
        const html = await response.text();

        // DEFENSIVE: Close any open dialogs before swapping views.
        // This prevents cross-tab dialog conflicts (e.g. Programs export modal
        // left open when user navigates to Settings).
        document.querySelectorAll('dialog[open]').forEach(d => d.close());

        container.innerHTML = html;
        AppState.currentView = viewId;

        // Notify screen readers of the page change silently but assertively
        announceToScreenReader(`Navigated to ${title} view.`);

        // At this phase, we map specific logical controllers to the views
        // NOTE: Controllers are still global for now until Phase 5
        if (viewId === 'registration' && window.initRegistrationController) window.initRegistrationController();
        if (viewId === 'records' && window.initRecordsController) window.initRecordsController();
        if (viewId === 'programs' && window.initProgramsController) window.initProgramsController();
        if (viewId === 'settings' && window.initSettingsController) window.initSettingsController();
        if (viewId === 'analytics' && window.initAnalyticsController) window.initAnalyticsController();

    } catch (e) {
        container.innerHTML = `<div class="card"><p class="required">Fatal UI Error: Cannot load view template ${viewId}</p></div>`;
    }
}
