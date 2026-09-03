import { announceToScreenReader, populateSelect } from '../utils/helpers.js';
import { showToast } from '../components/ui.js';

// Small-group threshold: categories below this count receive a subtle
// descriptive cue. This is descriptive, not a statistical warning.
const SMALL_GROUP_THRESHOLD = 30;

// Bars whose rendered height falls below this (px) can't legibly fit three
// stacked text lines (value / %), so their label moves
// above the bar instead of being clipped inside it (Bug 1.1).
const SHORT_BAR_LABEL_THRESHOLD_PX = 76;

// Stores a stable chart/table trigger descriptor so modal close can return focus
// to the exact origin even if the results DOM is refreshed while the dialog is open.
let drilldownReturnTarget = null;

// Current drill-down dataset. Search is intentionally scoped to these records
// and is applied only when the user submits the search form.
let drilldownSearchState = {
    people: [],
    isServiceMetric: false,
    metricCount: 0,
    uniquePeopleCount: 0,
};

let analyticsMethodologyReturnTarget = null;

let chartState = { orientation: 'auto' };

function formatMethodologyNumber(value) {
    return Number.isFinite(Number(value)) ? Number(value).toLocaleString() : 'Not provided';
}

function addMethodologyFact(container, label, value) {
    if (!container) return;
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    container.append(dt, dd);
}

// Reads the currently-applied filter selections from the filters form as a
// list of readable strings (e.g. "Program: DAO Christmas Gala Dinner").
// Shared by the filters-panel summary and the methodology dialog, so both
// describe the same active filters instead of drifting out of sync.
function getFilterSelections() {
    const form = document.getElementById('analytics-filters');
    if (!form) return [];
    const labels = {
        barangay: 'Barangay', sex: 'Sex', disability: 'Disability', skill: 'Skill',
        age_segment: 'Age', voter: 'Voter status', civil_status: 'Civil status',
        program_id: 'Program', time_period: 'Time period', pivot: 'Grouped by'
    };
    const selections = [];
    Array.from(form.elements).forEach((control) => {
        if (!control.name || control.disabled || control.id === 'filter-subject' || control.type === 'submit') return;
        if (control.type === 'checkbox') {
            if (control.id === 'filter-unskilled') {
                if (!control.checked) selections.push('No unrecorded skills');
            }
            return;
        }
        const value = control.value;
        if (!value || value === 'All' || value === 'All Ages' || value === 'All Time') return;
        if (control.name === 'pivot') return;
        const label = labels[control.name] || control.name;
        const option = control.selectedOptions?.[0]?.textContent?.trim() || value;
        selections.push(`${label}: ${option}`);
    });
    return selections;
}

function renderDynamicMethodology(metric, meta, pivotName) {
    const simpleDefinition = document.getElementById('analytics-methodology-definition');
    const modalDefinition = document.getElementById('analytics-methodology-definition-modal');
    const simpleFacts = document.getElementById('analytics-methodology-simple-facts');
    const technicalDefinitionFacts = document.getElementById('analytics-methodology-technical-definition-facts');
    const technicalCalculationFacts = document.getElementById('analytics-methodology-technical-calculation-facts');
    const technicalControlsFacts = document.getElementById('analytics-methodology-technical-controls-facts');
    if (!simpleDefinition || !modalDefinition || !simpleFacts || !technicalDefinitionFacts || !technicalCalculationFacts || !technicalControlsFacts) return;

    simpleFacts.replaceChildren();
    technicalDefinitionFacts.replaceChildren();
    technicalCalculationFacts.replaceChildren();
    technicalControlsFacts.replaceChildren();

    const unit = metric?.unit_of_analysis || 'defined metric';
    const population = metric?.population_definition || meta?.population_label || 'the selected population';
    const denominatorLabel = metric?.denominator_label || metric?.denominator_unit || 'the defined denominator';
    const overlap = Boolean(metric?.overlap_allowed);
    const validation = meta?.validation || {};
    const uncertainty = metric?.statistical_uncertainty || {};
    const scope = meta?.data_scope || 'Results are based on the data currently recorded and available in this system.';

    const joinNatural = (items) => items.length <= 1
        ? (items[0] || '')
        : items.length === 2
            ? `${items[0]} and ${items[1]}`
            : `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;

    const activeFilters = getFilterSelections();
    const filterClause = activeFilters.length ? ` Filtered to ${joinNatural(activeFilters)}.` : '';

    const plain = metric?.unit_of_analysis === 'valid_service_transaction'
        ? `This result counts valid service transactions in the selected service scope.${filterClause} A person may appear more than once when they received the service more than once.`
        : metric?.category_count_type === 'attribute_assignment'
            ? `This result counts people or service transactions that have the selected attribute.${filterClause} One record may contribute to more than one category.`
            : `This result counts ${String(unit).replaceAll('_', ' ')} in the selected population.${filterClause} Each person is counted once when the metric is person-based.`;

    simpleDefinition.textContent = plain;
    modalDefinition.textContent = plain;

    addMethodologyFact(simpleFacts, 'Grouping', pivotName || 'Selected grouping');
    addMethodologyFact(simpleFacts, 'What the number represents', metric?.numerator_label || metric?.category_count_type || 'Defined by the selected metric');
    addMethodologyFact(simpleFacts, 'How the percentage is read', metric?.percentage_definition || `Compared with ${denominatorLabel}.`);
    addMethodologyFact(simpleFacts, 'Can categories overlap?', overlap ? 'Yes. A person or transaction may contribute to more than one category.' : 'No. Categories are treated as mutually exclusive where defined.');
    addMethodologyFact(simpleFacts, 'Was the result checked?', validation.status || 'Not available');

    addMethodologyFact(technicalDefinitionFacts, 'Metric ID', metric?.metric_id || 'Not provided');
    addMethodologyFact(technicalDefinitionFacts, 'Unit of analysis', metric?.unit_of_analysis || 'Not provided');
    addMethodologyFact(technicalDefinitionFacts, 'Aggregation', metric?.aggregation_type || 'Not provided');
    addMethodologyFact(technicalDefinitionFacts, 'Count scope', metric?.count_scope || 'Not provided');
    addMethodologyFact(technicalDefinitionFacts, 'Category count type', metric?.category_count_type || 'Not provided');

    addMethodologyFact(technicalCalculationFacts, 'Population definition', population);
    addMethodologyFact(technicalCalculationFacts, 'Numerator unit', metric?.numerator_unit || metric?.category_count_type || 'Not provided');
    addMethodologyFact(technicalCalculationFacts, 'Denominator', `${formatMethodologyNumber(metric?.denominator)} ${denominatorLabel}`);
    addMethodologyFact(technicalCalculationFacts, 'Denominator unit', metric?.denominator_unit || 'Not provided');
    addMethodologyFact(technicalCalculationFacts, 'Overlap scope', metric?.overlap_scope || 'None');

    addMethodologyFact(technicalControlsFacts, 'Validity rule', metric?.validity_rule || 'Not provided');
    addMethodologyFact(technicalControlsFacts, 'Historical member status', metric?.historical_member_status_included ? 'Included — past service records still count even if a member\'s status has since changed.' : 'Not included — only counts members whose status is currently active.');
    addMethodologyFact(technicalControlsFacts, 'Statistical uncertainty', uncertainty.applicable ? (uncertainty.method || 'Applicable; method not specified') : 'Not applicable — this counts real records, not an estimate from a sample.');
    addMethodologyFact(technicalControlsFacts, 'Validation detail', validation.detail || 'No further detail beyond what\'s noted above.');
    addMethodologyFact(technicalControlsFacts, 'Data scope', scope);
}

function bindAnalyticsMethodologyDialog() {
    const dialog = document.getElementById('analytics-methodology-modal');
    const openBtn = document.getElementById('btn-open-analytics-methodology');
    const closeBtn = document.getElementById('btn-close-analytics-methodology');
    const bottomBtn = document.getElementById('btn-close-analytics-methodology-bottom');
    if (!dialog || !openBtn || !closeBtn || !bottomBtn) return;

    openBtn.addEventListener('click', () => {
        analyticsMethodologyReturnTarget = openBtn;
        if (!dialog.open) dialog.showModal();
        // Always start with the technical details collapsed, regardless of
        // whether it was left expanded the last time this dialog was open —
        // <details> state persists in the DOM across showModal()/close().
        const technicalDetails = dialog.querySelector('.analytics-methodology-technical');
        if (technicalDetails) technicalDetails.open = false;
        requestAnimationFrame(() => closeBtn.focus());
    });

    const close = () => {
        if (dialog.open) dialog.close('close');
    };
    closeBtn.addEventListener('click', close);
    bottomBtn.addEventListener('click', close);
    dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        close();
    });
    dialog.addEventListener('close', () => {
        const target = analyticsMethodologyReturnTarget;
        analyticsMethodologyReturnTarget = null;
        if (target?.isConnected) requestAnimationFrame(() => target.focus());
    });
}

function normalizeDrilldownSearchValue(value) {
    return String(value ?? '')
        .normalize('NFKC')
        .trim()
        .replace(/\s+/g, ' ')
        .toLocaleLowerCase();
}

function personMatchesDrilldownSearch(person, rawQuery) {
    const query = normalizeDrilldownSearchValue(rawQuery);
    if (!query) return true;

    const fields = [person.firstName, person.lastName, person.name, person.barangay]
        .map(normalizeDrilldownSearchValue);
    return fields.some(field => field.includes(query));
}

function bindDrilldownMemberActions(list) {
    if (!list) return;
    list.querySelectorAll('.drilldown-open-member').forEach(button => {
        button.addEventListener('click', () => {
            const row = button.closest('tr');
            if (row) activateDrilldownItem(row);
        });
    });
}

function renderDrilldownPeopleTable(people) {
    const list = document.getElementById('drilldown-list');
    const resultCount = document.getElementById('drilldown-result-count');
    if (!list) return;

    const { isServiceMetric, metricCount, uniquePeopleCount } = drilldownSearchState;
    const rowsHtml = people.map((person, index) => {
        const actionId = `drilldown-person-${index}`;
        const serviceCell = isServiceMetric ? `<td class=\"drilldown-service-count\">${person.transactions}</td>` : '';
        const statusCell = !isServiceMetric ? `<td>${escapeHtml(person.status)}</td>` : '';
        return `<tr class=\"drilldown-person-row\" data-pwd-id=\"${escapeHtml(person.id)}\">
                <td><strong>${escapeHtml(person.name)}</strong></td>
                <td>${escapeHtml(person.barangay)}</td>
                ${serviceCell}${statusCell}
                <td><button type=\"button\" class=\"drilldown-open-member\" id=\"${actionId}\" aria-label=\"Open member profile for ${escapeHtml(person.name)}\">Open member</button></td>
            </tr>`;
    }).join('');

    const tableHtml = isServiceMetric
        ? `<table class=\"modern-table drilldown-result-table\"><caption>People represented by the selected service result.</caption><thead><tr><th scope=\"col\">Name</th><th scope=\"col\">Barangay</th><th scope=\"col\">Service transactions</th><th scope=\"col\">Action</th></tr></thead><tbody>${rowsHtml}</tbody></table>`
        : `<table class=\"modern-table drilldown-result-table\"><caption>People contributing to the selected result.</caption><thead><tr><th scope=\"col\">Name</th><th scope=\"col\">Barangay</th><th scope=\"col\">Status</th><th scope=\"col\">Action</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;

    if (people.length) {
        list.innerHTML = tableHtml;
    } else {
        list.innerHTML = '<p id=\"drilldown-filter-empty\" class=\"drilldown-empty-state\"><strong>No matching people found</strong><span>Try a different search term.</span></p>';
    }

    bindDrilldownMemberActions(list);
    if (resultCount) {
        resultCount.textContent = `${people.length} ${people.length === 1 ? 'person' : 'people'} shown`;
    }
}

function rememberDrilldownReturnTarget(target) {
    if (!target) {
        drilldownReturnTarget = null;
        return;
    }
    drilldownReturnTarget = {
        element: target,
        id: target.id || null,
        selector: target.id ? `#${CSS.escape(target.id)}` : null,
    };
}

function restoreDrilldownReturnFocus() {
    const stored = drilldownReturnTarget;
    drilldownReturnTarget = null;
    if (!stored) return;

    const target = (stored.element && stored.element.isConnected)
        ? stored.element
        : (stored.selector ? document.querySelector(stored.selector) : null);
    if (!target) return;

    requestAnimationFrame(() => {
        if (!target.isConnected) return;
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        target.focus({ preventScroll: true });
    });
}

/**
 * Expand or collapse the Filters disclosure region.
 * Removes the panel from the tab order entirely when collapsed (via `inert`),
 * not just visually — both sighted and screen-reader users skip past it.
 */
function setFiltersExpanded(expanded) {
    const toggleBtn = document.getElementById('filters-toggle');
    const wrapper = document.getElementById('filters-panel-wrapper');
    if (!toggleBtn || !wrapper) return;

    toggleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    wrapper.classList.toggle('is-collapsed', !expanded);
    wrapper.inert = !expanded;
    const label = toggleBtn.querySelector('.filters-toggle-label');
    if (label) label.textContent = expanded ? 'Hide filters' : 'Show filters';
}

/**
 * The core Generate Report workflow moment: collapse Filters so Results gets
 * the full available space, move focus to the Results heading, and fire a
 * concise status announcement. Only ever called on actual submission — never
 * on individual filter edits.
 */
function completeGenerateWorkflow(announcement = 'Analysis results updated.') {
    setFiltersExpanded(false);

    const resultsHeading = document.getElementById('analytics-results-heading');
    if (resultsHeading) resultsHeading.focus();

    const statusEl = document.getElementById('analytics-status');
    if (statusEl) {
        statusEl.textContent = '';
        // Let the live-region announce the complete message as one update.
        requestAnimationFrame(() => {
            statusEl.textContent = announcement;
        });
    }
}

export async function initAnalyticsController() {
    try {
        const constants = await ApiClient.get('/constants');
        populateSelect('filter-barangay', constants.barangays, 'All Barangays');
        populateSelect('filter-civil-status', constants.civil_status, 'All Statuses');
        populateSelect('filter-disability', constants.disabilities, 'All Disability Types');
        populateSelect('filter-skill', constants.skills, 'All Skills');
        populateSelect('filter-voter', constants.voter_status, 'All Voter Statuses');

        // Load Programs for the "Service" subject
        const progData = await ApiClient.get('/programs');
        if (progData.programs) {
            const progSelect = document.getElementById('filter-program');
            if (progSelect) {
                // Use the stable program ID as the value; display the human-readable name.
                progSelect.innerHTML = '<option value="All">All Programs</option>' +
                    progData.programs.map(p => {
                        const id = p.program_id ?? p[0];
                        const name = p.name ?? p[1];
                        return `<option value="${id}">${name}</option>`;
                    }).join('');
            }
        }

        const subjectSelect = document.getElementById('filter-subject');

        // Frontend Chunk 1: visible analysis-area controls share the existing
        // hidden form subject as the single source of truth.
        const modeButtons = Array.from(document.querySelectorAll('input[data-analytics-subject]'));
        const filterSummaryEl = document.getElementById('analytics-filter-summary');
        const filterCountEl = document.getElementById('analytics-filter-count');
        const serviceSection = document.getElementById('filter-service-section');

        const updateFilterSummary = () => {
            const selections = getFilterSelections();
            const count = selections.length;
            if (filterCountEl) {
                filterCountEl.textContent = `${count} applied`;
                filterCountEl.classList.toggle('has-filters', count > 0);
                filterCountEl.setAttribute('aria-label', count ? `${count} filters applied` : 'No additional filters applied');
            }
            if (filterSummaryEl) {
                filterSummaryEl.textContent = count ? selections.slice(0, 3).join(' • ') + (count > 3 ? ` • +${count - 3} more` : '') : 'No additional filters applied.';
            }
        };

        const syncModeButtons = (subject) => {
            modeButtons.forEach((input) => {
                const active = input.dataset.analyticsSubject === subject;
                input.checked = active;
            });
        };
        modeButtons.forEach((input) => {
            input.addEventListener('change', () => {
                if (!subjectSelect || !input.checked) return;
                const subject = input.dataset.analyticsSubject;
                subjectSelect.value = subject;
                subjectSelect.dispatchEvent(new Event('change', { bubbles: true }));
                const filtersWrapper = document.getElementById('filters-panel-wrapper');
                if (filtersWrapper && filtersWrapper.classList.contains('is-collapsed')) {
                    setFiltersExpanded(true);
                }
            });
        });
        syncModeButtons(subjectSelect ? subjectSelect.value : 'Everyone');
        if (serviceSection) serviceSection.hidden = (subjectSelect ? subjectSelect.value : 'Everyone') !== 'Service';
        if (subjectSelect) {
            subjectSelect.addEventListener('change', () => {
                syncModeButtons(subjectSelect.value);
                const isService = subjectSelect.value === 'Service';
                if (serviceSection) serviceSection.hidden = !isService;
                updateFilterSummary();
            });
        }
        updateFilterSummary();
        const programGroup = document.getElementById('group-program');
        const timePeriodGroup = document.getElementById('group-time-period');
        const svcPivots = document.querySelectorAll('.svc-pivot');

        // Dynamically populate time period dropdown with current year going back to 2015
        const timePeriodSelect = document.getElementById('filter-time-period');
        if (timePeriodSelect) {
            const currentYear = new Date().getFullYear();
            let timePeriodHtml = '<option value="All Time">All Time</option><option value="This Year">This Year</option><option value="Last Year">Last Year</option>';
            for (let y = currentYear; y >= 2015; y--) {
                timePeriodHtml += `<option value="${y}">${y}</option>`;
            }
            timePeriodSelect.innerHTML = timePeriodHtml;
        }

        if (subjectSelect && programGroup) {
            subjectSelect.addEventListener('change', (e) => {
                const isService = e.target.value === 'Service';

                if (serviceSection) serviceSection.hidden = !isService;
                if (isService) {
                    programGroup.style.display = 'flex';
                    if (timePeriodGroup) timePeriodGroup.style.display = 'flex';
                    svcPivots.forEach(p => p.style.display = 'block');
                } else {
                    programGroup.style.display = 'none';
                    if (timePeriodGroup) timePeriodGroup.style.display = 'none';
                    svcPivots.forEach(p => p.style.display = 'none');

                    // Reset pivot if it was a service-only pivot
                    const pivotSelect = document.getElementById('filter-pivot');
                    if (pivotSelect && (pivotSelect.value.includes('Trend') || pivotSelect.value.includes('Seasonality') || pivotSelect.value.includes('Operational'))) {
                        pivotSelect.value = 'Barangay';
                    }
                }
            });
        }

        const form = document.getElementById('analytics-filters');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                await generateAnalyticsReport();
            });
            form.addEventListener('change', (event) => {
                if (event.target && event.target.id !== 'filter-subject') updateFilterSummary();
            });
        }

        // Filters disclosure (collapsible accordion)
        const filtersToggleBtn = document.getElementById('filters-toggle');
        const filtersWrapper = document.getElementById('filters-panel-wrapper');
        if (filtersToggleBtn && filtersWrapper) {
            filtersToggleBtn.addEventListener('click', () => {
                const isExpanded = filtersToggleBtn.getAttribute('aria-expanded') === 'true';
                setFiltersExpanded(!isExpanded);
                // Focus stays on the toggle button itself; the user tabs forward
                // into the now-available controls from there.
            });
        }

        // "Back to Filters" — always available near the Results region
        const backToFiltersBtn = document.getElementById('btn-back-to-filters');
        if (backToFiltersBtn) {
            backToFiltersBtn.addEventListener('click', () => {
                setFiltersExpanded(true);
                if (filtersToggleBtn) filtersToggleBtn.focus();
            });
        }

        const resetBtn = document.getElementById('btn-reset-filters');
        if (resetBtn && form) {
            resetBtn.addEventListener('click', () => {
                form.reset();
                if (programGroup) programGroup.style.display = 'none';
                if (timePeriodGroup) timePeriodGroup.style.display = 'none';
                if (serviceSection) serviceSection.hidden = true;
                svcPivots.forEach(p => p.style.display = 'none');

                document.getElementById('chart-canvas').innerHTML = '<div class="empty-state"><p>Filters reset. Click Generate Report.</p></div>';
                document.getElementById('chart-main-title').textContent = "Live View: Everyone";
                document.getElementById('stat-n').textContent = "\u2014";
                const scopeCount = document.getElementById('stat-n-scope');
                if (scopeCount) scopeCount.textContent = "—";
                document.getElementById('stat-visualized').textContent = "\u2014";
                document.getElementById('stat-verified').innerHTML = '<span class="stat-pending-pulse">\u2014</span>';
                document.getElementById('stat-verified').style.color = "var(--color-label-gray, #64748b)";
                document.getElementById('chart-insight-line').textContent = "";
                // Remove accent on N card
                const nCard = document.getElementById('stat-card-n');
                if (nCard) nCard.classList.remove('stat-top-value');
                // Reset view mode selector to locked/vertical
                setViewMode('vertical', false);
                chartState.orientation = 'auto';
                if (chartOrientationSelect) chartOrientationSelect.value = 'auto';
                updateFilterSummary();
                syncModeButtons(subjectSelect ? subjectSelect.value : 'Everyone');
                announceToScreenReader("Filters reset.");
            });
        }

        // 3. Drilldown Binding
        const closeBtn = document.getElementById('btn-close-drilldown');
        const dialog = document.getElementById('drilldown-modal');
        let drilldownOpenAnnouncement = '';
        if (closeBtn && dialog) {
            closeBtn.addEventListener('click', () => dialog.close('close'));
            dialog.addEventListener('cancel', () => {
                // Native dialog Escape closes the modal; keep the return-focus path intact.
                if (!drilldownReturnTarget) {
                    rememberDrilldownReturnTarget(window.lastFocusedChartBar || null);
                }
            });
            dialog.addEventListener('close', () => {
                const search = document.getElementById('drilldown-search');
                if (search) { search.value = ''; search.style.display = 'none'; }
                restoreDrilldownReturnFocus();
            });
            dialog.addEventListener('keydown', (event) => {
                if (event.key !== 'Tab') return;
                const focusables = Array.from(dialog.querySelectorAll(
                    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
                )).filter(el => el.offsetParent !== null);
                if (!focusables.length) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            });
            dialog.addEventListener('click', (event) => {
                if (event.target === dialog) dialog.close('backdrop');
            });
        }

        const closeBtnBottom = document.getElementById('btn-close-drilldown-bottom');
        if (closeBtnBottom && dialog) {
            closeBtnBottom.addEventListener('click', () => dialog.close());
        }

        const chartOrientationSelect = document.getElementById('chart-orientation');
        if (chartOrientationSelect) {
            chartOrientationSelect.addEventListener('change', () => {
                chartState.orientation = chartOrientationSelect.value;
                const currentMeta = window.currentAnalyticsMeta;
                const currentResults = window.currentAnalyticsResults;
                const pivotName = window.currentAnalyticsPivot || document.getElementById('filter-pivot')?.value || '';
                const chart = document.getElementById('chart-canvas');
                if (chart && Array.isArray(currentResults) && currentMeta) {
                    renderCustomCharts(chart, currentResults, currentMeta, pivotName, document.getElementById('filter-subject')?.value || 'Everyone');
                }
            });
        }

        const viewToggleBtn = document.getElementById('btn-toggle-view');
        if (viewToggleBtn) {
            viewToggleBtn.addEventListener('click', () => {
                const chartCanvas = document.getElementById('chart-canvas');
                const tableCanvas = document.getElementById('table-canvas');
                if (chartCanvas && tableCanvas) {
                    if (chartCanvas.style.display === 'none') {
                        chartCanvas.style.display = 'block';
                        tableCanvas.style.display = 'none';
                        viewToggleBtn.textContent = 'View as Table';
                        viewToggleBtn.setAttribute('aria-pressed', 'false');
                        viewToggleBtn.setAttribute('aria-label', 'View as Table — currently showing chart');
                    } else {
                        chartCanvas.style.display = 'none';
                        tableCanvas.style.display = 'block';
                        viewToggleBtn.textContent = 'View as Chart';
                        viewToggleBtn.setAttribute('aria-pressed', 'true');
                        viewToggleBtn.setAttribute('aria-label', 'View as Chart — currently showing table');
                    }
                }
            });
        }

        bindAnalyticsMethodologyDialog();

        const searchForm = document.getElementById('drilldown-search-row');
        const searchInput = document.getElementById('drilldown-search');
        const searchRow = document.getElementById('drilldown-search-row');
        if (searchForm && searchInput) {
            searchForm.addEventListener('submit', (event) => {
                event.preventDefault();
                const term = searchInput.value;
                const filteredPeople = drilldownSearchState.people.filter(person => personMatchesDrilldownSearch(person, term));
                renderDrilldownPeopleTable(filteredPeople);
                const summary = document.getElementById('drilldown-summary');
                if (summary) {
                    const total = drilldownSearchState.people.length;
                    const normalized = normalizeDrilldownSearchValue(term);
                    summary.textContent = normalized
                        ? `${filteredPeople.length} ${filteredPeople.length === 1 ? 'person' : 'people'} match “${term.trim()}” out of ${total} ${total === 1 ? 'person' : 'people'} in this result.`
                        : `Showing all ${total} ${total === 1 ? 'person' : 'people'} in this result.`;
                }
            });
            searchInput.addEventListener('keydown', (event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    searchInput.value = '';
                    renderDrilldownPeopleTable(drilldownSearchState.people);
                    const summary = document.getElementById('drilldown-summary');
                    if (summary) summary.textContent = `Showing all ${drilldownSearchState.people.length} ${drilldownSearchState.people.length === 1 ? 'person' : 'people'} in this result.`;
                }
            });
        }

        // When Member 360 (opened from a drilldown item) closes, return focus to that item
        // by reopening the drilldown modal it came from, rather than the chart bar.
        const member360Modal = document.getElementById('modal-member-360');
        if (member360Modal) {
            member360Modal.addEventListener('close', () => {
                if (!window.lastFocusedDrilldownItem) return;
                const item = window.lastFocusedDrilldownItem;
                window.lastFocusedDrilldownItem = null;

                const drilldownDialog = document.getElementById('drilldown-modal');
                const drilldownItemList = document.getElementById('drilldown-list');
                if (!drilldownDialog || !drilldownItemList || !drilldownItemList.contains(item)) return;

                drilldownDialog.showModal();
                const searchRow = document.getElementById('drilldown-search-row');
                const searchInputEl = document.getElementById('drilldown-search');
                if (searchRow) searchRow.hidden = drilldownSearchState.people.length === 0;
                if (searchInputEl) searchInputEl.style.display = drilldownSearchState.people.length ? 'block' : 'none';
                requestAnimationFrame(() => item.focus({ preventScroll: true }));
            });
        }

    } catch (e) {
        console.error("Failed to init analytics", e);
    }
}

// Roving tabindex helper: moves keyboard focus within the drilldown listbox
function moveDrilldownFocus(items, index) {
    items.forEach((li, i) => {
        li.setAttribute('tabindex', i === index ? '0' : '-1');
        li.setAttribute('aria-selected', i === index ? 'true' : 'false');
    });
    items[index].focus();
}

// Opens Member 360 for the given drilldown list item and closes the drilldown modal
function activateDrilldownItem(item) {
    const pwdId = item.getAttribute('data-pwd-id');
    if (!pwdId) return;
    window.lastFocusedDrilldownItem = item;
    document.getElementById('drilldown-modal').close();
    if (window.openMember360) window.openMember360(pwdId);
}

async function generateAnalyticsReport() {
    const btn = document.getElementById('btn-generate-report');
    if (!btn) return;
    const originalText = btn.textContent;
    btn.textContent = "Generating…";
    btn.disabled = true;

    const canvas = document.getElementById('chart-canvas');
    const tableCanvas = document.getElementById('table-canvas');
    if (canvas) {
        canvas.setAttribute('aria-busy', 'true');
        canvas.innerHTML = `<div class="analytics-loading-state" role="status" aria-live="polite"><div><span class="analytics-loading-spinner" aria-hidden="true"></span><strong>Generating analysis</strong><span>Applying your filters and preparing the results.</span></div></div>`;
    }
    if (tableCanvas) tableCanvas.setAttribute('aria-busy', 'true');

    try {
        const form = document.getElementById('analytics-filters');
        const formData = new FormData(form);
        const queryParams = new URLSearchParams();

        formData.forEach((value, key) => {
            if (value && value !== 'All' && value !== 'All Ages') {
                queryParams.append(key, value);
            }
        });

        // The pivot is the critical 'group by' field
        const pivot = formData.get('pivot');
        const subject = formData.get('subject');

        // Update Header
        const titleEl = document.getElementById('chart-main-title');
        titleEl.textContent = `Live View: ${subject} > ${pivot}`;

        // Fetch Data
        const response = await ApiClient.get(`/analytics/report?${queryParams.toString()}`);

        // Ensure clean canvas
        if (canvas) {
            canvas.innerHTML = '';
            canvas.setAttribute('role', 'group');
            canvas.setAttribute('aria-labelledby', 'chart-main-title');
        }
        if (tableCanvas) tableCanvas.innerHTML = '';
        document.getElementById('chart-insight-line').textContent = "";

        if (!response.results || response.results.length === 0) {
            const emptyHtml = `<div class="empty-state">
                <p aria-hidden="true" class="empty-state-icon">🔍</p>
                <p><strong>No records found</strong> matching these exact filters.</p>
            </div>`;
            canvas.innerHTML = emptyHtml;
            if (tableCanvas) tableCanvas.innerHTML = emptyHtml;

            // Generate Report workflow moment: collapse Filters, focus Results,
            // and announce the empty state in human terms.
            completeGenerateWorkflow('No matching records found for the current filters.');

            btn.textContent = originalText;
            btn.disabled = false;
            return;
        }

        // Render standard charts or overlap charts
        // Keep the latest result in a small in-memory view model so display-only
        // controls such as chart orientation can re-render without another API call.
        window.currentAnalyticsResults = Array.isArray(response.results) ? response.results : [];
        window.currentAnalyticsMeta = response.metadata || {};
        window.currentAnalyticsPivot = pivot;
        renderCustomCharts(canvas, window.currentAnalyticsResults, window.currentAnalyticsMeta, pivot, subject);

        // Add the mathematical integrity strip overlay
        renderIntegrityStrip(response.metadata);

        // Phase D: Enable the view-mode selector now that data is loaded
        if (window._analyticsSetViewMode) {
            window._analyticsSetViewMode('vertical', true);
        }

        // Visually indicate success
        const subtitle = document.getElementById('chart-subtitle');
        subtitle.textContent = `${response.metadata.total_people.toLocaleString()} people in ${response.metadata.population_label || 'the selected population'}; results grouped by ${pivot}.`;
        subtitle.style.color = "var(--color-success)";
        setTimeout(() => {
            subtitle.textContent = "Adjust filters below and click Generate Report.";
            subtitle.style.color = "inherit";
        }, 4000);

        // Generate Report workflow moment: collapse Filters, focus Results,
        // and announce the population plus the selected grouping.
        const populationCount = formatMetricCount(response.metadata.total_people);
        const populationLabel = response.metadata.population_label || 'selected population';
        const scopeCountEl = document.getElementById('stat-n-scope');
        if (scopeCountEl) scopeCountEl.textContent = populationCount;
        const scopeTitleEl = document.getElementById('analytics-scope-title');
        if (scopeTitleEl) scopeTitleEl.textContent = populationLabel;
        const scopeDescriptionEl = document.getElementById('analytics-scope-description');
        if (scopeDescriptionEl) scopeDescriptionEl.textContent = `Defined by the current filters and analytical scope. Results are grouped by ${pivot}.`;
        const metricContract = getMetricContract(response.metadata);
        updateAnalyticsVisualMetadata(metricContract, response.metadata, pivot);
        const metricLabel = metricCountDescriptor(metricContract).toLowerCase();
        const metricLabelEl = document.getElementById('stat-visualized-label');
        const metricHelpEl = document.getElementById('stat-visualized-help');
        const populationHelpEl = document.getElementById('stat-n-help');
        if (metricLabelEl) metricLabelEl.textContent = metricCountDescriptor(metricContract);
        if (metricHelpEl) {
            const denominatorText = metricContract.denominator_label
                ? `Percentage denominator: ${metricContract.denominator_label}.`
                : 'Defined by the selected analytical metric.';
            metricHelpEl.textContent = denominatorText;
        }
        if (populationHelpEl) {
            populationHelpEl.textContent = metricContract.unit_of_analysis === 'valid_service_transaction'
                ? 'People represented by the valid service activity in this analysis'
                : `Unique people in the ${populationLabel.toLowerCase()}.`;
        }
        const validationLabel = response.metadata.validation?.status || 'validation status unavailable';
        completeGenerateWorkflow(
            `Analysis updated. ${populationCount} people in the ${populationLabel}. Results grouped by ${pivot}. ` +
            `Category values represent ${metricLabel}. ${validationLabel}.`
        );

    } catch (err) {
        console.error("Report generation failed", err);
        if (canvas) {
            canvas.innerHTML = `<div class="empty-state"><p><strong>We couldn't generate this analysis.</strong></p><p>Please check your filters or connection and try again.</p></div>`;
        }
        announceToScreenReader('We could not generate this analysis. Please check your filters or connection and try again.');
        showToast("Failed to generate report. Check connection.", 'error');
    } finally {
        if (canvas) canvas.setAttribute('aria-busy', 'false');
        if (tableCanvas) tableCanvas.setAttribute('aria-busy', 'false');
        btn.textContent = originalText;
        btn.disabled = false;
    }
}

/**
 * Read the authoritative backend metric contract.
 * The frontend may present these values, but must not infer statistical meaning
 * from pivot names or legacy compatibility fields.
 */
function getMetricContract(meta) {
    const metric = meta && meta.metric;
    if (!metric || typeof metric !== 'object') {
        throw new Error('Analytics response is missing the authoritative metric contract.');
    }
    if (!Number.isFinite(Number(metric.denominator))) {
        throw new Error('Analytics metric contract has an invalid denominator.');
    }
    return metric;
}

function formatMetricCount(count) {
    const n = Number(count);
    return Number.isFinite(n) ? n.toLocaleString() : '0';
}

function percentageFromMetric(item) {
    const percentage = Number(item?.percentage);
    if (!Number.isFinite(percentage)) {
        throw new Error('Analytics result is missing an authoritative backend percentage.');
    }
    return percentage;
}

function metricCountDescriptor(metric) {
    if (metric.category_count_type === 'attribute_assignment') {
        return metric.numerator_label || 'Attribute assignments';
    }
    if (metric.category_count_type === 'service_transaction') {
        return metric.numerator_label || 'Service transactions';
    }
    if (metric.category_count_type === 'unique_person_with_attribute') {
        return metric.numerator_label || 'People with this attribute';
    }
    return metric.numerator_label || 'People';
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
}

function updateAnalyticsVisualMetadata(metric, meta, pivotName) {
    const unitBadge = document.getElementById('analytics-unit-badge');
    const overlapBadge = document.getElementById('analytics-overlap-badge');
    const visualDescription = document.getElementById('analytics-visual-description');
    const footerText = document.getElementById('analytics-chart-footer-text');
    const tableDescription = document.getElementById('analytics-table-description');

    const unit = metricCountDescriptor(metric);
    const denominator = metric.denominator_label || metric.denominator_unit || 'the defined denominator';
    const overlap = Boolean(metric.overlap_allowed);
    const isServiceMetric = metric?.unit_of_analysis === 'valid_service_transaction';

    if (unitBadge) unitBadge.textContent = `Unit: ${unit}`;
    if (overlapBadge) {
        overlapBadge.hidden = !overlap;
        overlapBadge.textContent = overlap ? 'Categories may overlap' : '';
    }
    if (visualDescription) {
        // This sits right beside the unit/overlap badges, so it shouldn't
        // restate what they already say — it's the interaction hint instead.
        visualDescription.textContent = isServiceMetric
            ? 'Select a bar to open the service transactions behind it.'
            : 'Select a bar to open the people behind it.';
    }
    if (footerText) {
        footerText.textContent = `Percentages are based on ${denominator}.`;
    }
    if (tableDescription) {
        // The one self-contained caption — a screen reader can land on the
        // table directly via quick-nav without ever passing the badges above,
        // so this is the only spot that still needs to spell out unit + overlap.
        tableDescription.textContent = `Exact ${unit.toLowerCase()} values grouped by ${pivotName}. ${overlap ? 'Categories may overlap.' : 'Categories are treated as mutually exclusive where defined.'}`;
    }
    renderDynamicMethodology(metric, meta, pivotName);
}

function renderIntegrityStrip(meta) {
    const metric = getMetricContract(meta);
    const denominator = Number(metric.denominator);
    const denominatorLabel = metric.denominator_label || metric.denominator_unit || 'records';
    const countLabel = metricCountDescriptor(metric);

    const nEl = document.getElementById('stat-n');
    const visEl = document.getElementById('stat-visualized');
    const verEl = document.getElementById('stat-verified');
    const nLabelEl = document.querySelector('#stat-card-n .stat-card-label');
    const visualizedLabelEl = document.querySelector('#stat-card-n')?.nextElementSibling?.querySelector('.stat-card-label');

    if (nEl) {
        // Primary population count comes directly from the backend metadata.
        nEl.textContent = formatMetricCount(meta.total_people);
    }
    if (nLabelEl) {
        nLabelEl.textContent = metric.unit_of_analysis === 'valid_service_transaction'
            ? (metric.subject === 'Service' ? 'People Served' : countLabel)
            : `${metric.population_label || 'People'} (N)`;
    }

    if (visEl) {
        // This is a count of the category results, not a second interpretation
        // of the metric. Keep the legacy card useful while making its meaning explicit.
        visEl.textContent = formatMetricCount(
            metric.category_count_type === 'attribute_assignment'
                ? meta.total_observations
                : meta.total_observations
        );
    }
    if (visualizedLabelEl) {
        visualizedLabelEl.textContent = metric.category_count_type === 'attribute_assignment'
            ? 'Category Assignments'
            : countLabel;
    }

    if (verEl) {
        const reconciliation = meta.validation && meta.validation.status;
        const validationCard = document.getElementById('stat-card-validation');
        if (validationCard) validationCard.classList.remove('validation-passed', 'validation-warning', 'pending-state');
        if (reconciliation) {
            verEl.textContent = reconciliation;
            const normalized = reconciliation.toLowerCase();
            if (normalized.includes('reconciled') || normalized.includes('passed')) {
                if (validationCard) validationCard.classList.add('validation-passed');
                verEl.style.color = 'var(--color-success, #059669)';
            } else {
                if (validationCard) validationCard.classList.add('validation-warning');
                verEl.style.color = 'var(--color-warning, #f59e0b)';
            }
        } else {
            if (validationCard) validationCard.classList.add('pending-state');
            // Do not manufacture a mathematical verdict in the browser.
            verEl.textContent = 'Pending';
            verEl.style.color = 'var(--color-label-gray, #64748b)';
        }
    }

    const nCard = document.getElementById('stat-card-n');
    if (nCard) nCard.classList.add('stat-top-value');
}

/**
 * Decorative Y-axis gridlines with numeric ticks (Section 4.2.2). Purely
 * visual — aria-hidden, since the real values already live in each bar's
 * visible text and its aria-label. Vertical (default) layout only; hidden
 * via CSS when the chart is toggled to the horizontal layout.
 */
function renderChartGridlines(container, maxCount) {
    if (!(maxCount > 0)) return;

    const grid = document.createElement('div');
    grid.className = 'chart-gridlines';
    grid.setAttribute('aria-hidden', 'true');

    const steps = 4; // 0%, 25%, 50%, 75%, 100%
    for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const value = Math.round(maxCount * frac);
        const line = document.createElement('div');
        line.className = 'chart-gridline';
        line.style.bottom = `${frac * 100}%`;
        line.innerHTML = `<span class="chart-gridline-tick">${value}</span>`;
        grid.appendChild(line);
    }

    // Insert first so bars (added afterward) paint above it.
    container.appendChild(grid);
}

function resolveChartOrientation(results, pivotName, preferred = 'auto') {
    if (preferred === 'horizontal' || preferred === 'vertical') return preferred;
    const labels = (results || []).map(item => String(item.label || ''));
    const categoryCount = labels.length;
    const longestLabel = labels.reduce((max, label) => Math.max(max, label.length), 0);
    const pivot = String(pivotName || '').toLowerCase();
    if (categoryCount > 12 || longestLabel > 24) return 'horizontal';
    if (['year', 'month', 'day_of_week', 'age_segment', 'workforce_segment'].includes(pivot)) return 'vertical';
    return 'vertical';
}

function renderCustomCharts(container, results, meta, pivotName, subjectLabel = 'Everyone') {
    const orientation = resolveChartOrientation(results, pivotName, chartState.orientation);
    container.classList.toggle('horizontal-layout', orientation === 'horizontal');
    container.dataset.chartOrientation = orientation;
    // 1. Find Max Value for Relative Scaling
    let maxCount = 0;
    let maxLabel = "";
    let maxIndex = -1;
    results.forEach((r, i) => {
        if (r.count > maxCount) {
            maxCount = r.count;
            maxLabel = r.label || "(Unspecified)";
            maxIndex = i;
        }
    });

    const metric = getMetricContract(meta);
    const denominator = Number(metric.denominator);

    // Set natural-language insight
    const insightLine = document.getElementById('chart-insight-line');
    if (insightLine) {
        const topResult = results[maxIndex] || {};
        let pct = percentageFromMetric(topResult).toFixed(1);
        insightLine.textContent = `Top category: ${maxLabel} (${maxCount} ${metricCountDescriptor(metric).toLowerCase()}, ${pct}% of ${metric.denominator_label || 'the denominator'})`;
    }

    // Decorative gridlines sit behind the bars.
    renderChartGridlines(container, maxCount);

    // Measure available height once so short bars can be detected up front —
    // percentage bar heights alone don't tell us whether text will fit.
    const availableHeightPx = container.clientHeight || 0;

    let firstButtonId = null;

    results.forEach((item, index) => {
        // Handle Nulls
        const labelText = item.label || "(Unspecified)";
        const safeLabelText = escapeHtml(labelText);
        const count = item.count;

        // Percentage is an authoritative backend value. The fallback is only
        // for compatibility with older responses that predate the contract.
        const pct = percentageFromMetric(item);

        // Calculate Height (Relative to Max for better visual curve, min 5%)
        let heightPct = 5;
        if (maxCount > 0) heightPct = Math.max(5, (count / maxCount) * 100);

        const isTopCategory = index === maxIndex;
        const isSmallGroup = count < SMALL_GROUP_THRESHOLD;

        // Descriptive cue for small groups. This does not imply statistical unreliability.
        const smallGroupCue = isSmallGroup ? " This is a small group." : "";
        const topCategoryText = isTopCategory ? " This is the top category." : "";

        // Determine programmatic ID
        const barId = `chart-bar-${index}`;
        if (index === 0) firstButtonId = barId;

        // --- Build Accessible Screen Reader String ---
        const srText = `${labelText}: ${count} ${metricCountDescriptor(metric).toLowerCase()}, which is ${pct.toFixed(1)}% of ${metric.denominator_label || 'the denominator'}.${topCategoryText}${smallGroupCue} Press Enter to view details.`;

        // Create HTML Wrapper
        const wrapper = document.createElement('div');
        wrapper.className = 'html-chart-bar-wrapper';

        // Create the interactive Button
        const btn = document.createElement('button');
        btn.className = 'html-bar-interactive';
        btn.id = barId;
        btn.setAttribute('aria-label', srText);
        btn.setAttribute('tabindex', '0'); // CRITICAL: Makes it keyboard/screen reader focusable
        // Start height/width at 0 for animation
        btn.style.height = '0%';
        btn.style.setProperty('--bar-size', '0%');

        // Top category / small group: each signal is paired with a visible,
        // non-color cue so meaning is never conveyed by color alone.
        if (isTopCategory) btn.classList.add('is-top-category');
        if (isSmallGroup) btn.classList.add('is-small-group');

        // Below the legibility threshold, the value/% move to a compact
        // label above the bar instead of being clipped inside it (Bug 1.1).
        // Only applies to the default vertical layout — the horizontal layout
        // uses a fixed row height and already fits its (shorter) label set.
        const barHeightPx = availableHeightPx * (heightPct / 100);
        const isShortBar = !container.classList.contains('horizontal-layout')
            && availableHeightPx > 0
            && barHeightPx < SHORT_BAR_LABEL_THRESHOLD_PX;

        if (isShortBar) {
            btn.innerHTML = '';
        } else {
            btn.innerHTML = `
                <span class="bar-value">${count}</span>
                <span class="bar-pct">${pct.toFixed(1)}%</span>
            `;
        }

        // Badges (top category / small group) and, for short bars, the compact
        // label all live in one stack positioned above the bar so nothing is
        // ever clipped — decorative only, the same info is in the aria-label.
        if (isTopCategory || isSmallGroup || isShortBar) {
            const aboveStack = document.createElement('div');
            aboveStack.className = 'bar-above-stack';
            aboveStack.setAttribute('aria-hidden', 'true');

            let badgesHtml = '';
            if (isTopCategory) badgesHtml += `<span class="bar-badge bar-badge-top">★ Top category</span>`;
            if (isSmallGroup) badgesHtml += `<span class="bar-badge bar-badge-small-group">Small group</span>`;
            if (isShortBar) {
                badgesHtml += `<span class="bar-label-above-value">
                    <span class="bar-value-sm">${count}</span>
                    <span class="bar-pct-sm">${pct.toFixed(1)}%</span>
                </span>`;
            }
            aboveStack.innerHTML = badgesHtml;
            btn.appendChild(aboveStack);
        }

        // Drill-down Binding
        btn.addEventListener('click', () => {
            window.lastFocusedChartBar = btn;
            rememberDrilldownReturnTarget(btn);
            triggerDrillDown(labelText, pivotName, btn);
        });

        const labelHtml = `<div class="bar-label-bottom" title="${safeLabelText}">${safeLabelText}</div>`;

        wrapper.appendChild(btn);
        wrapper.insertAdjacentHTML('beforeend', labelHtml);
        container.appendChild(wrapper);

        // Trigger CSS animation slightly delayed for waterfall effect
        setTimeout(() => {
            btn.style.height = `${heightPct}%`;
            btn.style.setProperty('--bar-size', `${heightPct}%`);
        }, 50 + (index * 40));
    });

    // --- Build accessible table view ---
    const tableContainer = document.getElementById('table-canvas');
    if (tableContainer) {
        const existingScroll = tableContainer.querySelector('.analytics-table-scroll');
        const scrollHost = existingScroll || tableContainer;
        let tableHTML = `<table class="modern-table analytics-result-table">
            <caption>Detailed ${escapeHtml(metricCountDescriptor(metric).toLowerCase())} by ${escapeHtml(pivotName)}. Percentages use ${escapeHtml(metric.denominator_label || 'the defined denominator')}.</caption>
            <thead>
                <tr>
                    <th scope="col">Rank</th>
                    <th scope="col">Category / Segment</th>
                    <th scope="col">Count</th>
                    <th scope="col">Percentage</th>
                    <th scope="col"><span class="sr-only">Actions</span><span aria-hidden="true">Action</span></th>
                </tr>
            </thead>
            <tbody>`;

        results.forEach((item, idx) => {
            const labelText = item.label || "(Unspecified)";
            const safeLabel = escapeHtml(labelText);
            const count = item.count;
            const pct = percentageFromMetric(item);
            const actionId = `table-drilldown-${idx}`;
            tableHTML += `<tr>
                <td class="analytics-rank">${idx + 1}</td>
                <td class="analytics-category-cell">${safeLabel}</td>
                <td class="analytics-count-cell">${formatMetricCount(count)}</td>
                <td class="analytics-pct-cell">${pct.toFixed(1)}%</td>
                <td><button type="button" class="analytics-row-action" id="${actionId}" data-category-index="${idx}">View results</button></td>
            </tr>`;
        });

        tableHTML += `</tbody></table>`;
        scrollHost.innerHTML = tableHTML;

        scrollHost.querySelectorAll('.analytics-row-action').forEach((button) => {
            const idx = Number(button.dataset.categoryIndex);
            const item = results[idx];
            if (!item) return;
            const unit = item.metric_count_label || metricCountDescriptor(item).toLowerCase();
            button.setAttribute('aria-label', `View ${unit} for ${item.label || '(Unspecified)'}`);
            button.addEventListener('click', () => {
                rememberDrilldownReturnTarget(button);
                triggerDrillDown(item.label || '(Unspecified)', pivotName, button);
            });
        });
    }
}

// Ensure the form data is passed up so the modal knows what it's searching for
async function triggerDrillDown(clickedValue, pivotName, returnTarget = null) {
    const dialog = document.getElementById('drilldown-modal');
    const closeBtn = document.getElementById('btn-close-drilldown');
    const title = document.getElementById('drilldown-title');
    const summary = document.getElementById('drilldown-summary');
    const definition = document.getElementById('drilldown-definition');
    const countLabel = document.getElementById('drilldown-count-label');
    const countValue = document.getElementById('drilldown-count');
    const uniquePeopleBlock = document.getElementById('drilldown-unique-people-block');
    const uniquePeopleValue = document.getElementById('drilldown-unique-people');
    const list = document.getElementById('drilldown-list');
    const searchInput = document.getElementById('drilldown-search');
    const searchRow = document.getElementById('drilldown-search-row');
    const resultCount = document.getElementById('drilldown-result-count');

    if (!dialog) return;

    title.textContent = `Details: ${clickedValue}`;
    summary.setAttribute('role', 'status');
    summary.textContent = "Loading records from database...";
    if (countLabel) countLabel.textContent = 'Results';
    if (countValue) countValue.textContent = '—';
    if (definition) definition.textContent = 'The supporting records follow the metric used by the selected result.';
    if (uniquePeopleBlock) uniquePeopleBlock.hidden = true;
    if (uniquePeopleValue) uniquePeopleValue.textContent = '—';
    list.innerHTML = "";
    if (returnTarget) {
        rememberDrilldownReturnTarget(returnTarget);
    } else if (!drilldownReturnTarget) {
        rememberDrilldownReturnTarget(window.lastFocusedChartBar || null);
    }
    dialog.showModal();
    requestAnimationFrame(() => {
        if (closeBtn) closeBtn.focus();
    });

    try {
        const form = document.getElementById('analytics-filters');
        const formData = new FormData(form);
        const queryParams = new URLSearchParams();

        // 1. Pass all global filters
        formData.forEach((value, key) => {
            if (value && value !== 'All' && !value.startsWith('All ')) {
                queryParams.append(key, value);
            }
        });

        // 2. Pass the specific drill-down pivot requirement
        queryParams.append('drilldown_pivot', pivotName);
        queryParams.append('drilldown_value', clickedValue);

        const data = await ApiClient.get(`/analytics/drilldown?${queryParams.toString()}`);
        const metric = data.metric || {};
        const metricCount = Number.isFinite(Number(metric.count)) ? Number(metric.count) : (Number(data.count) || 0);
        const uniquePeopleCount = Number.isFinite(Number(metric.unique_people_count))
            ? Number(metric.unique_people_count)
            : (Number(data.people_count) || 0);
        const metricLabel = metric.count_label || 'results';

        if (countLabel) countLabel.textContent = metricLabel;
        if (countValue) countValue.textContent = formatMetricCount(metricCount);
        const isServiceMetric = metric.unit_of_analysis === 'valid_service_transaction';
        if (uniquePeopleBlock) uniquePeopleBlock.hidden = !isServiceMetric;
        if (uniquePeopleValue) uniquePeopleValue.textContent = formatMetricCount(uniquePeopleCount);
        if (definition) {
            definition.textContent = metric.overlap_allowed
                ? `${metricLabel}. Categories may overlap; one record can legitimately contribute to more than one category.`
                : `${metricLabel}. Repeated service activity remains as separate service records where applicable.`;
        }

        if (!data.members || data.members.length === 0) {
            setTimeout(() => {
                summary.textContent = "No matching records found in this category.";
            }, 50);
            if (searchRow) searchRow.hidden = true;
            list.insertAdjacentHTML('beforeend', '<li id="drilldown-filter-empty" class="drilldown-empty-state"><strong>No matching records found</strong><span>There are no supporting records in this category.</span></li>');
            return;
        }

        if (searchRow) searchRow.hidden = false;
        if (searchInput) searchInput.style.display = 'block';

        // Render an accessible table. Service drill-down groups repeated service
        // transactions by unique person for verification while retaining the
        // authoritative transaction total in the metric summary.
        const byPerson = new Map();
        (data.members || []).forEach(m => {
            const id = String(m[0] || '');
            if (!id || byPerson.has(id) && !isServiceMetric) return;
            if (isServiceMetric && byPerson.has(id)) {
                byPerson.get(id).transactions += 1;
                return;
            }
            byPerson.set(id, {
                id,
                firstName: m[1] || '',
                lastName: m[3] || '',
                name: `${m[1] || ''} ${m[3] || ''}`.trim() || '(Unnamed member)',
                barangay: m[12] || 'Not recorded',
                status: m[15] || 'Active',
                transactions: 1
            });
        });

        const people = Array.from(byPerson.values()).sort((a, b) => a.name.localeCompare(b.name));
        drilldownSearchState = {
            people,
            isServiceMetric,
            metricCount,
            uniquePeopleCount,
        };
        renderDrilldownPeopleTable(people);

        setTimeout(() => {
            const recordSentence = metric.unit_of_analysis === 'valid_service_transaction'
                ? `${formatMetricCount(uniquePeopleCount)} unique people representing ${formatMetricCount(metricCount)} ${metricLabel}.`
                : `${formatMetricCount(metricCount)} ${metricLabel}.`;
            summary.textContent = `Showing ${recordSentence.charAt(0).toLowerCase() + recordSentence.slice(1)}`;
        }, 50);

    } catch (err) {
        console.error("Drilldown failed", err);
        summary.textContent = "Error loading records. Check connection.";
    }
}
