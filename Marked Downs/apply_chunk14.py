from pathlib import Path

root = Path('/mnt/data/chunk14_work')
html = root / 'web/views/analytics.html'
js = root / 'web/js/controllers/analytics.js'
test = root / 'tests/test_analytics_chunk14.py'

s = html.read_text(encoding='utf-8')
s = s.replace(
'''<p id="analytics-status" role="status" aria-live="polite" class="sr-only"></p>''',
'''<p id="analytics-status" role="status" aria-live="polite" aria-atomic="true" class="sr-only"></p>''')
s = s.replace(
'''        <div class="chart-header flex-between" style="padding-bottom: 8px;">''',
'''        <div class="chart-header flex-between" style="padding-bottom: 8px;">''')
s = s.replace(
'''        <div class="custom-chart-container" id="chart-canvas" aria-live="off" aria-busy="false" role="group"
            aria-labelledby="chart-main-title">''',
'''        <div class="custom-chart-container" id="chart-canvas" aria-live="off" aria-busy="false" role="group"
            aria-labelledby="chart-main-title" aria-describedby="chart-subtitle chart-insight-line">''')
s = s.replace(
'''<dialog id="drilldown-modal" aria-labelledby="drilldown-title" class="accessible-modal">''',
'''<dialog id="drilldown-modal" aria-labelledby="drilldown-title" aria-describedby="drilldown-summary" class="accessible-modal">''')
s = s.replace(
'''            <ul id="drilldown-list" class="record-list" role="listbox" aria-label="Members in this category">''',
'''            <ul id="drilldown-list" class="record-list" role="listbox" aria-labelledby="drilldown-title" aria-describedby="drilldown-summary">''')
html.write_text(s, encoding='utf-8')

j = js.read_text(encoding='utf-8')
j = j.replace(
'''        // 3. Drilldown Binding
        const closeBtn = document.getElementById('btn-close-drilldown');
        const dialog = document.getElementById('drilldown-modal');''',
'''        // 3. Drilldown Binding
        const closeBtn = document.getElementById('btn-close-drilldown');
        const dialog = document.getElementById('drilldown-modal');
        let drilldownReturnTarget = null;
        let drilldownOpenAnnouncement = '';''')
j = j.replace(
'''        if (closeBtn && dialog) {
            closeBtn.addEventListener('click', () => dialog.close());
            // Restore focus when closed
            dialog.addEventListener('close', () => {
                const search = document.getElementById('drilldown-search');
                if (search) { search.value = ''; search.style.display = 'none'; }
                if (window.lastFocusedChartBar) window.lastFocusedChartBar.focus();
            });
        }''',
'''        if (closeBtn && dialog) {
            closeBtn.addEventListener('click', () => dialog.close('close'));
            dialog.addEventListener('cancel', () => {
                // Native dialog Escape closes the modal; keep the return-focus path intact.
                drilldownReturnTarget = drilldownReturnTarget || window.lastFocusedChartBar || null;
            });
            dialog.addEventListener('close', () => {
                const search = document.getElementById('drilldown-search');
                if (search) { search.value = ''; search.style.display = 'none'; }
                const returnTarget = drilldownReturnTarget || window.lastFocusedChartBar;
                drilldownReturnTarget = null;
                if (returnTarget && returnTarget.isConnected) {
                    requestAnimationFrame(() => returnTarget.focus());
                }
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
        }''')
j = j.replace(
'''        // Drill-down Binding
        btn.addEventListener('click', () => {
            window.lastFocusedChartBar = btn;
            triggerDrillDown(labelText, pivotName);
        });''',
'''        // Drill-down Binding
        btn.addEventListener('click', () => {
            window.lastFocusedChartBar = btn;
            triggerDrillDown(labelText, pivotName, btn);
        });''')
j = j.replace(
'''async function triggerDrillDown(clickedValue, pivotName) {''',
'''async function triggerDrillDown(clickedValue, pivotName, returnTarget = null) {''')
j = j.replace(
'''    title.textContent = `Details: ${clickedValue}`;
    summary.setAttribute('role', 'status');
    summary.textContent = "Loading records from database...";
    list.innerHTML = "";
    dialog.showModal();''',
'''    title.textContent = `Details: ${clickedValue}`;
    summary.setAttribute('role', 'status');
    summary.textContent = "Loading records from database...";
    list.innerHTML = "";
    drilldownReturnTarget = returnTarget || window.lastFocusedChartBar || null;
    dialog.showModal();
    requestAnimationFrame(() => {
        if (closeBtn) closeBtn.focus();
    });''')
j = j.replace(
'''        if (!data.members || data.members.length === 0) {
            setTimeout(() => {
                summary.textContent = "No visible records found (some may be marked private or deleted).";
            }, 50);''',
'''        if (!data.members || data.members.length === 0) {
            setTimeout(() => {
                summary.textContent = "No matching records found in this category.";
            }, 50);''')
j = j.replace(
'''            summary.textContent = `Found ${data.members.length} members. Use arrow keys to navigate. Press Enter or Space to view member profile.`;''',
'''            summary.textContent = `Found ${data.members.length} records in this category. Use arrow keys to navigate. Press Enter or Space to view the member profile.`;''')
js.write_text(j, encoding='utf-8')

test.write_text('''from pathlib import Path\n\nROOT = Path(__file__).resolve().parents[1]\nJS = (ROOT / 'web/js/controllers/analytics.js').read_text(encoding='utf-8')\nHTML = (ROOT / 'web/views/analytics.html').read_text(encoding='utf-8')\n\n\ndef test_results_status_region_is_atomic_and_chart_has_context():\n    assert 'id="analytics-status" role="status" aria-live="polite" aria-atomic="true"' in HTML\n    assert 'id="chart-canvas" aria-live="off" aria-busy="false" role="group"' in HTML\n    assert 'aria-describedby="chart-subtitle chart-insight-line"' in HTML\n\n\ndef test_drilldown_has_programmatic_description_and_focus_return():\n    assert 'aria-describedby="drilldown-summary"' in HTML\n    assert 'aria-labelledby="drilldown-title" aria-describedby="drilldown-summary"' in HTML\n    assert 'drilldownReturnTarget' in JS\n    assert 'returnTarget.isConnected' in JS\n\n\ndef test_drilldown_dialog_has_keyboard_focus_cycle_and_initial_focus():\n    assert "dialog.addEventListener('keydown'" in JS\n    assert "event.key !== 'Tab'" in JS\n    assert 'closeBtn.focus()' in JS\n\n\ndef test_empty_drilldown_message_is_human_friendly():\n    assert 'No matching records found in this category.' in JS\n''', encoding='utf-8')

print('patched')
