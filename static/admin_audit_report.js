// --- Global Flags ---
let isAuthContextReady = false;
let isDomContentLoaded = false;

function _getDateRangeQueryString() {
    const start = startDateInput ? startDateInput.value : null;
    const end = endDateInput ? endDateInput.value : null;
    if (start && end) {
        const startISO = new Date(start + 'T00:00:00').toISOString();
        const endISO = new Date(end + 'T23:59:59').toISOString();
        return `?start_date=${encodeURIComponent(startISO)}&end_date=${encodeURIComponent(endISO)}`;
    }
    return '';
}

function setQuickRange(range) {
    const now = new Date();
    const toDateStr = d => d.toISOString().slice(0, 10);
    let start, end;
    switch (range) {
        case 'today':
            start = end = toDateStr(now);
            break;
        case 'yesterday': {
            const y = new Date(now); y.setDate(y.getDate() - 1);
            start = end = toDateStr(y);
            break;
        }
        case 'this_week': {
            const dow = now.getDay(); // 0=Sun
            const s = new Date(now); s.setDate(s.getDate() - dow);
            start = toDateStr(s); end = toDateStr(now);
            break;
        }
        case 'last_week': {
            const dow = now.getDay();
            const s = new Date(now); s.setDate(s.getDate() - dow - 7);
            const e = new Date(s); e.setDate(e.getDate() + 6);
            start = toDateStr(s); end = toDateStr(e);
            break;
        }
        case 'this_month':
            start = toDateStr(new Date(now.getFullYear(), now.getMonth(), 1));
            end = toDateStr(now);
            break;
        case 'last_month': {
            const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const e = new Date(now.getFullYear(), now.getMonth(), 0);
            start = toDateStr(s); end = toDateStr(e);
            break;
        }
        default: return;
    }
    if (startDateInput) startDateInput.value = start;
    if (endDateInput) endDateInput.value = end;
}

let startDateInput = null; 
let endDateInput = null; 
let fetchReportButton = null; 
let reportTableBody = null;
let reportStatus = null;
let toggleRawDataButton = null;
let rawDataTableContainer = null;

// Elements for Global Page Activity Report
let fetchGlobalActivityReportButton = null;
let globalActivityReportStatus = null;
let globalPageActivityChartCanvas = null;
let globalPageActivityList = null;
let toggleGlobalChartTypeButton = null;
let globalPageActivityChartInstance = null; // To hold the chart instance
let currentGlobalChartType = 'bar'; // Default chart type
let lastGlobalReportData = []; // Store the data for re-rendering chart

// Elements for Page Scope Button Activity Report
let pageSelectorDropdown = null;
let fetchPageButtonReportButton = null;
let pageButtonReportStatus = null;
let pageButtonActivityChartCanvas = null;
let pageButtonActivityList = null;
let pageButtonActivityChartInstance = null;
let currentWakeWordEntries = []; // for export
let currentReportData = []; // for sorting and export
let currentButtonActivityData = []; // aggregated page-button data (for type filtering)
let currentPageRawEntries = [];     // raw activity entries for the current page (for pool_page filtering)
let activeButtonFilter = null;      // null | {dim: 'type'|'pool_page', value: string|number}
let tapButtonChartType = 'bar';     // 'bar' | 'pie' for the Button Clicks Chart
let currentUserIsTap = false;       // set by detectInterfaceModeAndConfigureReports
let rawDataFilters = {};            // col key → lowercase filter string
let currentFilteredReportData = []; // current filtered view of currentReportData (used for CSV export)

function downloadCSV(filename, headers, rows) {
    const escape = v => '"' + String(v).replace(/"/g, '""') + '"';
    const lines = [headers.map(escape).join(','), ...rows.map(r => r.map(escape).join(','))];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
}

// Set default date range (e.g., last 24 hours)
const now = new Date();
const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

// --- Initialization Function ---
async function initializePage() {
    if (isAuthContextReady && isDomContentLoaded) {
        console.log("user_diary_admin.js: Auth context and DOM ready. Initializing page.");

        // Assign DOM Elements
        startDateInput = document.getElementById('startDate');
        endDateInput = document.getElementById('endDate');
        fetchReportButton = document.getElementById('fetchReportButton');
        reportTableBody = document.getElementById('reportTableBody');
        reportStatus = document.getElementById('reportStatus');
        toggleRawDataButton = document.getElementById('toggleRawDataButton');
        rawDataTableContainer = document.getElementById('rawDataTableContainer');

        // Elements for Global Page Activity Report
        fetchGlobalActivityReportButton = document.getElementById('fetchGlobalActivityReportButton');
        globalActivityReportStatus = document.getElementById('globalActivityReportStatus');
        globalPageActivityChartCanvas = document.getElementById('globalPageActivityChart');
        globalPageActivityList = document.getElementById('globalPageActivityList');
        toggleGlobalChartTypeButton = document.getElementById('toggleGlobalChartTypeButton');

        // Elements for Page Scope Button Activity Report
        pageSelectorDropdown = document.getElementById('pageSelectorDropdown');
        fetchPageButtonReportButton = document.getElementById('fetchPageButtonReportButton');
        pageButtonReportStatus = document.getElementById('pageButtonReportStatus');
        pageButtonActivityChartCanvas = document.getElementById('pageButtonActivityChart');
        pageButtonActivityList = document.getElementById('pageButtonActivityList');

        // Format for date input: YYYY-MM-DD
        endDateInput.value = now.toISOString().slice(0, 10);
        startDateInput.value = yesterday.toISOString().slice(0, 10);

        // Basic check for essential elements
        //if (!startDateInput || !endDateInput || !fetchReportButton || !reportTableBody || !reportStatus || !toggleRawDataButton || !rawDataTableContainer  || fetchGlobalActivityReportButton || !globalActivityReportStatus || !globalPageActivityChartCanvas || !globalPageActivityList || !toggleGlobalChartTypeButton || !pageSelectorDropdown || !fetchPageButtonReportButton || !pageButtonReportStatus || !pageButtonActivityChartCanvas || !pageButtonActivityList) {
        //    console.error("CRITICAL ERROR: One or more essential DOM elements for admin_audit_report.js not found.");
        //    return;
        //}

        // Add Event Listeners
        fetchReportButton.addEventListener('click', fetchAuditReport);

        toggleRawDataButton.addEventListener('click', () => {
            const isHidden = rawDataTableContainer.classList.toggle('hidden');
            toggleRawDataButton.textContent = isHidden ? 'Show Raw Data Table' : 'Hide Raw Data Table';
        });

        const exportRawDataButton = document.getElementById('exportRawDataButton');
        if (exportRawDataButton) {
            exportRawDataButton.addEventListener('click', () => {
                const exportData = currentFilteredReportData.length ? currentFilteredReportData : currentReportData;
                if (!exportData || !exportData.length) { alert('No data to export. Refresh Raw Data first.'); return; }
                const headers = currentUserIsTap
                    ? ['Timestamp','Page','Button Text','Question','Type','LLM Generated']
                    : ['Timestamp','Page','Button Text','Question','Button Summary','Type','LLM Generated','Originating Button'];
                const rows = exportData.map(e => {
                    const base = [
                        new Date(e.timestamp).toLocaleString(), e.page_name || '', e.button_text || '',
                        _isWakeWordEntry(e) ? _extractWakeWordQuestion(e) : '',
                    ];
                    if (!currentUserIsTap) base.push(e.button_summary || '');
                    base.push(e.button_type || '', e.is_llm_generated ? 'Yes' : 'No');
                    if (!currentUserIsTap) base.push(e.originating_button_text || '');
                    return base;
                });
                downloadCSV('raw_data_report.csv', headers, rows);
            });
        }

        const exportWakeWordButton = document.getElementById('exportWakeWordButton');
        if (exportWakeWordButton) {
            exportWakeWordButton.addEventListener('click', () => {
                if (!currentWakeWordEntries || !currentWakeWordEntries.length) { alert('No data to export. Generate Wake Word Q&A Report first.'); return; }
                const headers = ['Timestamp','Question','Answer Selected','Page'];
                const rows = currentWakeWordEntries.map(e => [
                    new Date(e.timestamp).toLocaleString(), e.page_context_prompt || '', e.button_text || '', e.page_name || ''
                ]);
                downloadCSV('wake_word_qa_report.csv', headers, rows);
            });
        }


        // Initialize sorting state
        let sortColumn = null;
        let sortDirection = 'asc';
        // currentReportData is module-level for sorting and export

        if (fetchGlobalActivityReportButton) {
            fetchGlobalActivityReportButton.addEventListener('click', fetchAndRenderGlobalPageActivity);

        }

        if (toggleGlobalChartTypeButton) {
            toggleGlobalChartTypeButton.addEventListener('click', () => {
                if (currentGlobalChartType === 'bar') {
                    currentGlobalChartType = 'pie';
                    toggleGlobalChartTypeButton.textContent = 'Show Bar Chart';
                } else {
                    currentGlobalChartType = 'bar';
                    toggleGlobalChartTypeButton.textContent = 'Show Pie Chart';
                }
                // Re-render the chart with the new type if data is available
                if (lastGlobalReportData.length > 0) {
                    renderGlobalPageActivityChart(lastGlobalReportData, currentGlobalChartType);
                }
            });
        }

        if (fetchPageButtonReportButton) {
            fetchPageButtonReportButton.addEventListener('click', fetchAndRenderPageButtonActivity);
        }


    // Tap interface report wiring
    const tapBoardReportBtn = document.getElementById('fetchTapBoardReportButton');
    const tapBoardChartToggle = document.getElementById('toggleTapBoardChartTypeButton');
    const tapButtonReportBtn = document.getElementById('fetchTapButtonReportButton');

    if (tapBoardReportBtn) tapBoardReportBtn.addEventListener('click', fetchAndRenderTapBoardActivity);
    if (tapBoardChartToggle) tapBoardChartToggle.addEventListener('click', () => {
        tapBoardChartType = tapBoardChartType === 'bar' ? 'pie' : 'bar';
        tapBoardChartToggle.textContent = tapBoardChartType === 'bar' ? 'Show Pie Chart' : 'Show Bar Chart';
        if (lastTapBoardData.length) renderTapBoardChart(lastTapBoardData, tapBoardChartType);
    });
    if (tapButtonReportBtn) tapButtonReportBtn.addEventListener('click', fetchAndRenderTapButtonActivity);

    const tapButtonChartToggle = document.getElementById('toggleTapButtonChartTypeButton');
    if (tapButtonChartToggle) tapButtonChartToggle.addEventListener('click', () => {
        tapButtonChartType = tapButtonChartType === 'bar' ? 'pie' : 'bar';
        tapButtonChartToggle.textContent = tapButtonChartType === 'bar' ? 'Show Pie Chart' : 'Show Bar Chart';
        if (currentButtonActivityData.length) _renderButtonActivityView(activeButtonFilter);
    });

    const filterClearBtn = document.getElementById('buttonActivityFilterClear');
    if (filterClearBtn) filterClearBtn.addEventListener('click', () => _applyButtonFilter(null));

    // Raw Data column filter buttons (Excel-style dropdown)
    document.querySelectorAll('.raw-col-filter-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation(); // prevent triggering column sort
            const dropdown = document.getElementById('rawFilterDropdown');
            if (dropdown && !dropdown.classList.contains('hidden') && _rawFilterCurrentCol === btn.dataset.col) {
                _closeColumnFilterDropdown();
            } else {
                _openColumnFilterDropdown(btn.dataset.col, btn);
            }
        });
    });
    document.getElementById('rawFilterApply')?.addEventListener('click', _applyColumnFilter);
    document.getElementById('rawFilterClose')?.addEventListener('click', _closeColumnFilterDropdown);
    document.getElementById('rawFilterSelectAll')?.addEventListener('click', () => {
        document.querySelectorAll('#rawFilterCheckboxList input[type=checkbox]').forEach(cb => {
            cb.checked = true;
            _rawFilterPendingSet.add(cb.value);
        });
    });
    document.getElementById('rawFilterClearAll')?.addEventListener('click', () => {
        _rawFilterPendingSet.clear();
        document.querySelectorAll('#rawFilterCheckboxList input[type=checkbox]').forEach(cb => { cb.checked = false; });
    });
    // Close filter dropdown when clicking outside it
    document.addEventListener('click', (e) => {
        const dropdown = document.getElementById('rawFilterDropdown');
        if (dropdown && !dropdown.classList.contains('hidden') &&
            !dropdown.contains(e.target) && !e.target.closest('.raw-col-filter-btn')) {
            _closeColumnFilterDropdown();
        }
    });

    const wakeWordReportBtn = document.getElementById('fetchWakeWordReportButton');
    if (wakeWordReportBtn) wakeWordReportBtn.addEventListener('click', fetchAndRenderWakeWordActivity);

    // Initial Data Load
    populatePageSelector(); // Populate dropdown on load
    checkAuditConsent();   // Show banner and disable buttons if consent is missing
    detectInterfaceModeAndConfigureReports();
}
}

// --- Consent gate for audit reporting ---
async function checkAuditConsent() {
    const banner = document.getElementById('audit-consent-banner');
    const emailInput = document.getElementById('audit-consent-email');
    const sendBtn = document.getElementById('audit-send-consent-btn');
    const checkBtn = document.getElementById('audit-check-consent-btn');
    const statusEl = document.getElementById('audit-consent-status');

    if (!banner) return;

    let consentData = {};
    try {
        const r = await window.authenticatedFetch('/api/consent', { method: 'GET' });
        if (r.ok) consentData = await r.json();
    } catch (_) {}

    const isMinor = consentData.is_minor_under_13 !== false; // fail-closed: unset → minor
    const consentVerified = !!consentData.consent_given_at;

    if (isMinor && !consentVerified) {
        // Show banner and disable report buttons
        banner.classList.remove('hidden');
        [
            fetchReportButton, fetchGlobalActivityReportButton, fetchPageButtonReportButton,
            document.getElementById('fetchTapBoardReportButton'),
            document.getElementById('fetchTapButtonReportButton'),
            document.getElementById('fetchWakeWordReportButton'),
        ].forEach(btn => {
            if (btn) { btn.disabled = true; btn.classList.add('opacity-50', 'cursor-not-allowed'); }
        });

        // Pre-fill email if already known from a prior wizard run
        if (consentData.parent_email && emailInput) emailInput.value = consentData.parent_email;

        // Wire Send Email button
        if (sendBtn) {
            sendBtn.addEventListener('click', async () => {
                const email = emailInput ? emailInput.value.trim() : '';
                if (!email || !email.includes('@')) {
                    if (statusEl) { statusEl.textContent = 'Please enter a valid email address.'; statusEl.className = 'text-xs text-red-600'; statusEl.classList.remove('hidden'); }
                    return;
                }
                sendBtn.disabled = true;
                sendBtn.textContent = 'Sending…';
                try {
                    const r = await window.authenticatedFetch('/api/consent/initiate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ parent_email: email }),
                    });
                    if (r.ok) {
                        sendBtn.textContent = 'Sent ✓';
                        sendBtn.style.background = '#166534';
                        if (statusEl) { statusEl.textContent = `Consent email sent to ${email}. Ask the parent to check their inbox, then click Check for Consent.`; statusEl.className = 'text-xs text-green-700'; statusEl.classList.remove('hidden'); }
                    } else {
                        const e = await r.json().catch(() => ({}));
                        sendBtn.disabled = false;
                        sendBtn.textContent = 'Retry';
                        if (statusEl) { statusEl.textContent = e.detail || 'Email could not be sent — please try again.'; statusEl.className = 'text-xs text-red-600'; statusEl.classList.remove('hidden'); }
                    }
                } catch (_) {
                    sendBtn.disabled = false;
                    sendBtn.textContent = 'Retry';
                    if (statusEl) { statusEl.textContent = 'Email could not be sent — please try again.'; statusEl.className = 'text-xs text-red-600'; statusEl.classList.remove('hidden'); }
                }
            });
        }

        // Wire Check for Consent button
        if (checkBtn) {
            checkBtn.addEventListener('click', async () => {
                checkBtn.disabled = true;
                checkBtn.textContent = 'Checking…';
                try {
                    const r = await window.authenticatedFetch('/api/consent', { method: 'GET' });
                    const d = r.ok ? await r.json() : {};
                    if (d.consent_given_at) {
                        // Consent confirmed — hide banner, re-enable buttons, refresh
                        banner.classList.add('hidden');
                        [
                            fetchReportButton, fetchGlobalActivityReportButton, fetchPageButtonReportButton,
                            document.getElementById('fetchTapBoardReportButton'),
                            document.getElementById('fetchTapButtonReportButton'),
                            document.getElementById('fetchTapSpecialReportButton'),
                            document.getElementById('fetchWakeWordReportButton'),
                        ].forEach(btn => {
                            if (btn) { btn.disabled = false; btn.classList.remove('opacity-50', 'cursor-not-allowed'); }
                        });
                        if (statusEl) { statusEl.textContent = 'Consent confirmed — activity reporting is now active.'; statusEl.className = 'text-xs text-green-700'; statusEl.classList.remove('hidden'); }
                    } else {
                        checkBtn.disabled = false;
                        checkBtn.textContent = 'Check for Consent';
                        if (statusEl) { statusEl.textContent = 'Consent not yet received — ask the parent to check their email and click the link.'; statusEl.className = 'text-xs text-amber-700'; statusEl.classList.remove('hidden'); }
                    }
                } catch (_) {
                    checkBtn.disabled = false;
                    checkBtn.textContent = 'Check for Consent';
                    if (statusEl) { statusEl.textContent = 'Check failed — please try again.'; statusEl.className = 'text-xs text-red-600'; statusEl.classList.remove('hidden'); }
                }
            });
        }
    }
}


function showStatus(message, isError = false, duration = 5000) {
    reportStatus.textContent = message;
    reportStatus.className = `mb-4 text-sm ${isError ? 'text-red-600' : 'text-green-600'}`;
    if (duration > 0) {
        setTimeout(() => {
            if (reportStatus.textContent === message) {
                reportStatus.textContent = '';
                reportStatus.className = 'mb-4 text-sm';
            }
        }, duration);
    }
}

async function fetchAuditReport() {
    const startDate = startDateInput.value;
    const endDate = endDateInput.value;

    if (!startDate || !endDate) {
        showStatus("Please select both a start and end date.", true);
        return;
    }

    // Start of selected start day, end of selected end day
    const startISO = new Date(startDate + 'T00:00:00').toISOString();
    const endISO = new Date(endDate + 'T23:59:59').toISOString();

    if (new Date(startISO) >= new Date(endISO)) {
        showStatus("Start date must be before end date.", true);
        return;
    }

    showStatus("Fetching report...", false, 0);
    reportTableBody.innerHTML = '<tr><td colspan="8" class="table-cell text-center">Loading...</td></tr>';

    try {
        const response = await window.authenticatedFetch(`/api/audit/activity-report?start_date=${encodeURIComponent(startISO)}&end_date=${encodeURIComponent(endISO)}`,
        { // ** NEW Endpoint **
        headers: { 'Content-Type': 'application/json' }, 
    }
    );

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ detail: `HTTP error ${response.status}` }));
            throw new Error(errorData.detail || `Failed to fetch report: ${response.statusText}`);
        }

        const reportData = await response.json();
        currentReportData = reportData; // Store for sorting
        // Clear any active column filters so a fresh load shows all data
        rawDataFilters = {};
        _updateFilterButtonIndicators();
        renderReport(reportData);
        // Auto-show the raw data table so the user doesn't need a second click
        if (rawDataTableContainer) {
            rawDataTableContainer.classList.remove('hidden');
            if (toggleRawDataButton) toggleRawDataButton.textContent = 'Hide Raw Data Table';
        }
        showStatus(`Report loaded. Found ${reportData.length} entries.`, false);

    } catch (error) {
        console.error('Error fetching audit report:', error);
        showStatus(`Error: ${error.message}`, true);
        reportTableBody.innerHTML = `<tr><td colspan="8" class="table-cell text-center text-red-500">Error loading report: ${error.message}</td></tr>`;
    }
}

// --- Raw Data column filter (Excel-style multi-select dropdown) ---
let _rawFilterCurrentCol = null;
let _rawFilterPendingSet = new Set();

function _getRawCellDisplayValue(entry, col) {
    switch (col) {
        case 'timestamp': return new Date(entry.timestamp).toLocaleDateString();
        case 'page_name': return entry.page_name || '';
        case 'button_text': return entry.button_text || '';
        case 'question': return _isWakeWordEntry(entry) ? _extractWakeWordQuestion(entry) : '';
        case 'button_summary': return entry.button_summary || '';
        case 'button_type': return entry.button_type || '';
        case 'is_llm_generated': return entry.is_llm_generated ? 'Yes' : 'No';
        case 'originating_button_text': return entry.originating_button_text || '';
        default: return '';
    }
}

function _applyRawDataFilters(data) {
    const activeFilters = Object.entries(rawDataFilters).filter(([, v]) => v && v.size > 0);
    if (!activeFilters.length) return data;
    return data.filter(entry =>
        activeFilters.every(([col, selectedSet]) => selectedSet.has(_getRawCellDisplayValue(entry, col)))
    );
}

function _updateFilterButtonIndicators() {
    document.querySelectorAll('.raw-col-filter-btn').forEach(btn => {
        const col = btn.dataset.col;
        const active = rawDataFilters[col] && rawDataFilters[col].size > 0;
        btn.classList.toggle('text-blue-600', active);
        btn.classList.toggle('font-bold', active);
        btn.classList.toggle('text-gray-400', !active);
        btn.title = active ? `Filter active (${rawDataFilters[col].size} selected) — click to edit` : 'Filter';
    });
}

function _openColumnFilterDropdown(col, anchorEl) {
    const dropdown = document.getElementById('rawFilterDropdown');
    const checkboxList = document.getElementById('rawFilterCheckboxList');
    if (!dropdown || !checkboxList) return;
    _rawFilterCurrentCol = col;

    // Unique display values from full dataset, sorted
    const valueSet = new Set();
    currentReportData.forEach(e => {
        const v = _getRawCellDisplayValue(e, col);
        if (v !== '') valueSet.add(v);
    });
    const sortedValues = [...valueSet].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    // Start with current active selection for this column
    _rawFilterPendingSet = new Set(rawDataFilters[col] || []);

    checkboxList.innerHTML = '';
    if (!sortedValues.length) {
        checkboxList.innerHTML = '<p class="text-xs text-gray-400 py-2 px-1">No values available.</p>';
    } else {
        sortedValues.forEach(val => {
            const label = document.createElement('label');
            label.className = 'flex items-center gap-2 cursor-pointer hover:bg-blue-50 px-1 py-0.5 rounded';
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.value = val;
            cb.checked = _rawFilterPendingSet.has(val);
            cb.className = 'accent-blue-600 cursor-pointer';
            cb.addEventListener('change', () => {
                if (cb.checked) _rawFilterPendingSet.add(val);
                else _rawFilterPendingSet.delete(val);
            });
            const span = document.createElement('span');
            span.textContent = val || '(blank)';
            span.className = 'text-sm text-gray-700 select-none';
            label.append(cb, span);
            checkboxList.appendChild(label);
        });
    }

    // Position below the anchor; flip upward if too close to the bottom of the viewport
    const rect = anchorEl.getBoundingClientRect();
    const maxH = 320;
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const top = spaceBelow >= Math.min(maxH, 150)
        ? rect.bottom + 2
        : Math.max(8, rect.top - Math.min(maxH, spaceBelow < 150 ? maxH : spaceBelow) - 2);
    dropdown.style.top = `${top}px`;
    dropdown.style.left = `${Math.min(rect.left, window.innerWidth - 220)}px`;
    dropdown.classList.remove('hidden');
}

function _closeColumnFilterDropdown() {
    document.getElementById('rawFilterDropdown')?.classList.add('hidden');
    _rawFilterCurrentCol = null;
}

function _applyColumnFilter() {
    if (!_rawFilterCurrentCol) return;
    if (_rawFilterPendingSet.size === 0) {
        delete rawDataFilters[_rawFilterCurrentCol];
    } else {
        rawDataFilters[_rawFilterCurrentCol] = new Set(_rawFilterPendingSet);
    }
    _updateFilterButtonIndicators();
    if (currentReportData.length) renderReport(currentReportData, null, 'asc');
    _closeColumnFilterDropdown();
}

function renderReport(data, columnToSort = null, direction = 'asc') {
    reportTableBody.innerHTML = ''; // Clear previous results

    if (!Array.isArray(data) || data.length === 0) {
        reportTableBody.innerHTML = '<tr><td colspan="8" class="table-cell text-center">No data found for the selected period.</td></tr>';
        currentFilteredReportData = [];
        return;
    }

    // Apply column filters
    const filtered = _applyRawDataFilters(data);
    currentFilteredReportData = filtered;

    if (!filtered.length) {
        reportTableBody.innerHTML = '<tr><td colspan="8" class="table-cell text-center text-gray-400">No rows match the current filters.</td></tr>';
        return;
    }

    // Sort filtered data
    if (columnToSort) {
        filtered.sort((a, b) => {
            let valA = a[columnToSort];
            let valB = b[columnToSort];
            if (columnToSort === 'timestamp') { valA = new Date(valA); valB = new Date(valB); }
            else if (typeof valA === 'string') { valA = valA.toLowerCase(); valB = valB.toLowerCase(); }
            else if (typeof valA === 'boolean') { valA = valA ? 1 : 0; valB = valB ? 1 : 0; }
            if (valA < valB) return direction === 'asc' ? -1 : 1;
            if (valA > valB) return direction === 'asc' ? 1 : -1;
            return 0;
        });
    } else {
        filtered.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    }

    filtered.forEach(entry => {
        const row = reportTableBody.insertRow();

        const timestampCell = row.insertCell();
        timestampCell.className = 'table-cell';
        timestampCell.textContent = new Date(entry.timestamp).toLocaleString();

        const pageNameCell = row.insertCell();
        pageNameCell.className = 'table-cell';
        pageNameCell.textContent = entry.page_name || 'N/A';

        ['button_text'].forEach(key => {
            const cell = row.insertCell();
            cell.className = 'table-cell';
            cell.textContent = entry[key] || '';
        });

        // Question: only show for actual wake word entries; extract bare question from follow-up context
        const questionCell = row.insertCell();
        questionCell.className = 'table-cell';
        questionCell.textContent = _isWakeWordEntry(entry) ? _extractWakeWordQuestion(entry) : '';

        ['button_summary'].forEach(key => {
            const cell = row.insertCell();
            cell.className = 'table-cell';
            cell.textContent = entry[key] || '';
        });

        row.insertCell().textContent = entry.button_type || '';
        row.insertCell().textContent = entry.is_llm_generated ? 'Yes' : 'No';
        row.insertCell().textContent = entry.originating_button_text || '';

        Array.from(row.cells).forEach(cell => cell.classList.add('table-cell'));
    });

}

// Add sort listeners to table headers
document.querySelectorAll('#rawDataTableContainer th').forEach((headerCell, index) => {
    headerCell.addEventListener('click', () => {
        const columnKey = getColumnKeyByIndex(index);
        if (!columnKey) return;

        if (sortColumn === columnKey) {
            sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            sortColumn = columnKey;
            sortDirection = 'asc';
        }
        renderReport(currentReportData, sortColumn, sortDirection);
    });
});

function getColumnKeyByIndex(index) {
    const columnKeys = [
        'timestamp', 'page_name', 'button_text', 'page_context_prompt', 'button_summary',
        'button_type', 'is_llm_generated', 'originating_button_text'
    ];
    return columnKeys[index] || null;
}

// --- Global Page Activity Report Functions ---
async function fetchAndRenderGlobalPageActivity() {
    showGlobalActivityStatus("Fetching global page activity report...", false, 0);
    globalPageActivityList.innerHTML = '<li>Loading...</li>';
    if (globalPageActivityChartInstance) {
        globalPageActivityChartInstance.destroy();
        globalPageActivityChartInstance = null;
    }

    try {
        const response = await window.authenticatedFetch(`/api/audit/reports/global-page-activity${_getDateRangeQueryString()}`,
            { // ** NEW Endpoint **
        headers: { 'Content-Type': 'application/json' },
    }
        );
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ detail: `HTTP error ${response.status}` }));
            throw new Error(errorData.detail || `Failed to fetch report: ${response.statusText}`);
        }
        const reportData = await response.json();

        if (!Array.isArray(reportData) || reportData.length === 0) {
            showGlobalActivityStatus("No global page activity data found.", false);
            globalPageActivityList.innerHTML = '<li>No data to display.</li>';
            return;
        }

        lastGlobalReportData = reportData; // Store for potential re-renders
        renderGlobalPageActivityChart(reportData, currentGlobalChartType); // Pass current chart type
        renderGlobalPageActivityList(reportData);
        showGlobalActivityStatus(`Global page activity report loaded. Found ${reportData.length} page entries.`, false);

    } catch (error) {
        console.error('Error fetching global page activity report:', error);
        showGlobalActivityStatus(`Error: ${error.message}`, true);
        globalPageActivityList.innerHTML = `<li class="text-red-500">Error loading report: ${error.message}</li>`;
    }
}

function _drillIntoPage(pageName) {
    const pageButtonSection = document.getElementById('scan-page-button-section');
    if (pageButtonSection) pageButtonSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => fetchAndRenderPageButtonActivity(pageName), 300);
}

function renderGlobalPageActivityChart(data, chartType = 'bar') {
    if (globalPageActivityChartInstance) {
        globalPageActivityChartInstance.destroy();
    }
    const ctx = globalPageActivityChartCanvas.getContext('2d');

    // Prepare data for chart - top N pages or all if less than N
    const topN = 15;
    const sortedData = [...data].sort((a, b) => b.clicks - a.clicks);
    const chartData = chartType === 'pie'
        ? sortedData.slice(0, topN).filter(item => item.clicks > 0)
        : sortedData.slice(0, topN);

    if (chartData.length === 0 && chartType === 'pie') {
        showGlobalActivityStatus("No data with clicks > 0 to display in Pie Chart.", false);
        return;
    }

    const handleChartClick = (event, elements) => {
        if (elements.length > 0) {
            const index = elements[0].index;
            const pageName = chartData[index] && chartData[index].page_name;
            if (pageName && chartData[index].clicks > 0) {
                _drillIntoPage(pageName);
            }
        }
    };

    const hoverOptions = {
        onHover: (event, elements) => {
            event.native.target.style.cursor = elements.length > 0 ? 'pointer' : 'default';
        }
    };

    let chartConfig;

    if (chartType === 'pie') {
        const pieColors = chartData.map((_, index) => {
            const hue = (index * (360 / Math.max(1, chartData.length))) % 360;
            return `hsl(${hue}, 70%, 60%)`;
        });
        chartConfig = {
            type: 'pie',
            data: {
                labels: chartData.map(item => item.page_name),
                datasets: [{
                    label: 'Page Clicks',
                    data: chartData.map(item => item.clicks),
                    backgroundColor: pieColors,
                    hoverOffset: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                onClick: handleChartClick,
                ...hoverOptions,
                plugins: {
                    legend: { position: 'top' },
                    title: {
                        display: true,
                        text: [`Top ${chartData.length} Visited Pages (Excl. Home)`, 'Click a slice to view button activity']
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                let label = context.label || '';
                                if (label) label += ': ';
                                if (context.parsed !== null) label += context.parsed + ' clicks';
                                return label;
                            }
                        }
                    }
                }
            }
        };
    } else { // 'bar' chart
        chartConfig = {
            type: 'bar',
            data: {
                labels: chartData.map(item => item.page_name),
                datasets: [{
                    label: 'Page Clicks',
                    data: chartData.map(item => item.clicks),
                    backgroundColor: chartData.map(item => item.clicks > 0 ? 'rgba(54, 162, 235, 0.6)' : 'rgba(255, 99, 132, 0.2)'),
                    borderColor: chartData.map(item => item.clicks > 0 ? 'rgba(54, 162, 235, 1)' : 'rgba(255, 99, 132, 1)'),
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                onClick: handleChartClick,
                ...hoverOptions,
                scales: {
                    y: { beginAtZero: true, ticks: { stepSize: 1 } },
                    x: { ticks: { autoSkip: false, maxRotation: 70, minRotation: 45 } }
                },
                plugins: {
                    legend: { display: false },
                    title: {
                        display: true,
                        text: [`Top ${chartData.length} Visited Pages (Excl. Home)`, 'Click a bar to view button activity']
                    }
                }
            }
        };
    }
    globalPageActivityChartInstance = new Chart(ctx, chartConfig);
}

function renderGlobalPageActivityList(data) {
    globalPageActivityList.innerHTML = '';
    if (data.length === 0) {
        globalPageActivityList.innerHTML = '<li>No page activity data to display.</li>';
        return;
    }
    data.forEach(item => {
        const listItem = document.createElement('li');
        listItem.textContent = `${item.page_name}: ${item.clicks} clicks ${item.is_defined ? '' : '(Not currently defined in pages.json)'}`;
        if (item.clicks === 0 && item.is_defined) {
            listItem.classList.add('text-orange-600', 'font-semibold');
        } else if (!item.is_defined && item.clicks > 0) {
            listItem.classList.add('text-red-600', 'italic');
        } else if (item.clicks > 0) {
            listItem.classList.add('cursor-pointer', 'hover:text-blue-600', 'hover:underline');
            listItem.title = 'Click to view button activity for this page';
            listItem.addEventListener('click', () => _drillIntoPage(item.page_name));
        }
        globalPageActivityList.appendChild(listItem);
    });
}

function showGlobalActivityStatus(message, isError = false, duration = 5000) {
    globalActivityReportStatus.textContent = message;
    globalActivityReportStatus.className = `mb-4 text-sm ${isError ? 'text-red-600' : 'text-green-600'}`;
    if (duration > 0) {
        setTimeout(() => {
            if (globalActivityReportStatus.textContent === message) {
                globalActivityReportStatus.textContent = '';
                globalActivityReportStatus.className = 'mb-4 text-sm';
            }
        }, duration);
    }
}

// --- Page Scope Button Activity Report Functions ---
async function populatePageSelector() {
    if (!pageSelectorDropdown) return;
    try {
        const response = await window.authenticatedFetch('/api/page-names',
            {
                headers: { 'Content-Type': 'application/json' }, 
            }
        );
        if (!response.ok) throw new Error('Failed to load page names');
        const pageNames = await response.json();
        pageSelectorDropdown.innerHTML = '<option value="">-- Select a Page --</option>'; // Clear loading/default
        if (pageNames.length === 0) {
            pageSelectorDropdown.innerHTML = '<option value="">No pages found</option>';
            return;
        }
        pageNames.forEach(name => {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            pageSelectorDropdown.appendChild(option);
        });
    } catch (error) {
        console.error("Error populating page selector:", error);
        pageSelectorDropdown.innerHTML = '<option value="">Error loading pages</option>';
        showPageButtonStatus(`Error loading page list: ${error.message}`, true);
    }
}

async function fetchAndRenderPageButtonActivity(overridePageName) {
    const selectedPageName = overridePageName || pageSelectorDropdown.value;
    if (overridePageName && pageSelectorDropdown) {
        pageSelectorDropdown.value = overridePageName;
    }
    if (!selectedPageName) {
        showPageButtonStatus("Please select a page.", true);
        return;
    }

    showPageButtonStatus(`Fetching button activity for page: ${selectedPageName}...`, false, 0);
    pageButtonActivityList.innerHTML = '<li>Loading...</li>';
    if (pageButtonActivityChartInstance) {
        pageButtonActivityChartInstance.destroy();
        pageButtonActivityChartInstance = null;
    }

    try {
        const response = await window.authenticatedFetch(`/api/audit/reports/page-button-activity/${encodeURIComponent(selectedPageName)}${_getDateRangeQueryString()}`,
        { // ** NEW Endpoint **
                headers: { 'Content-Type': 'application/json' },
        }
    );
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ detail: `HTTP error ${response.status}` }));
            throw new Error(errorData.detail || `Failed to fetch report for ${selectedPageName}: ${response.statusText}`);
        }
        const reportData = await response.json();

        if (!Array.isArray(reportData) || reportData.length === 0) {
            showPageButtonStatus(`No button activity data found for page: ${selectedPageName}.`, false);
            pageButtonActivityList.innerHTML = '<li>No data to display.</li>';
            return;
        }

        renderPageButtonActivityChart(reportData, selectedPageName);
        renderPageButtonActivityList(reportData);
        showPageButtonStatus(`Report loaded for page: ${selectedPageName}. Found ${reportData.length} button entries.`, false);

    } catch (error) {
        console.error(`Error fetching report for page ${selectedPageName}:`, error);
        showPageButtonStatus(`Error: ${error.message}`, true);
        pageButtonActivityList.innerHTML = `<li class="text-red-500">Error loading report: ${error.message}</li>`;
    }
}

function renderPageButtonActivityChart(data, pageName) {
    if (pageButtonActivityChartInstance) {
        pageButtonActivityChartInstance.destroy();
    }
    const ctx = pageButtonActivityChartCanvas.getContext('2d');
    const topN = 15;
    const sortedData = [...data].sort((a, b) => b.clicks - a.clicks);
    const chartData = sortedData.slice(0, topN).filter(item => item.clicks > 0); // Only show buttons with clicks

    if (chartData.length === 0) {
        showPageButtonStatus("No buttons with clicks > 0 to display in chart for this page.", false, 0);
        // Optionally clear canvas or draw "No data"
        return;
    }

    pageButtonActivityChartInstance = new Chart(ctx, {
        type: 'bar', // Default to bar, can add toggle later
        data: {
            labels: chartData.map(item => item.button_text.length > 20 ? item.button_text.substring(0,17) + '...' : item.button_text),
            datasets: [{
                label: 'Button Clicks',
                data: chartData.map(item => item.clicks),
                backgroundColor: chartData.map(item => {
                    if (item.source_type === "Defined Static") return 'rgba(54, 162, 235, 0.7)'; // Blue for static
                    if (item.source_type === "LLM Generated Click") return 'rgba(75, 192, 192, 0.7)'; // Teal for LLM
                    return 'rgba(255, 159, 64, 0.7)'; // Orange for other
                }),
                borderColor: chartData.map(item => {
                    if (item.source_type === "Defined Static") return 'rgba(54, 162, 235, 1)';
                    if (item.source_type === "LLM Generated Click") return 'rgba(75, 192, 192, 1)';
                    return 'rgba(255, 159, 64, 1)';
                }),
                borderWidth: 1
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } }, x: { ticks: { autoSkip: false, maxRotation: 70, minRotation: 45 }}},
            plugins: { legend: { display: true, position: 'top', labels: { generateLabels: function(chart) { /* Custom legend if needed */ return Chart.defaults.plugins.legend.labels.generateLabels(chart); } } }, title: { display: true, text: `Top Button Clicks for Page: ${pageName}` } }
        }
    });
}

function renderPageButtonActivityList(data) {
    pageButtonActivityList.innerHTML = '';
    if (data.length === 0) {
        pageButtonActivityList.innerHTML = '<li>No button activity data to display for this page.</li>';
        return;
    }
    data.forEach(item => {
        const listItem = document.createElement('li');
        let typeLabel = item.source_type;
        if (item.source_type === "Defined Static" && item.clicks === 0) {
            listItem.classList.add('text-orange-600', 'font-semibold'); // Highlight unused defined
            typeLabel += " (Unused)";
        } else if (item.source_type === "Clicked (Not Defined Static)") {
            listItem.classList.add('text-purple-600', 'italic');
        }
        listItem.textContent = `${item.button_text}: ${item.clicks} clicks (Type: ${typeLabel})${item.button_summary && item.button_summary !== item.button_text ? ' - Summary: ' + item.button_summary : ''}`;
        pageButtonActivityList.appendChild(listItem);
    });
}

function showPageButtonStatus(message, isError = false, duration = 5000) {
    pageButtonReportStatus.textContent = message;
    pageButtonReportStatus.className = `mb-4 text-sm ${isError ? 'text-red-600' : 'text-green-600'}`;
    if (duration > 0) { setTimeout(() => { if (pageButtonReportStatus.textContent === message) { pageButtonReportStatus.textContent = ''; pageButtonReportStatus.className = 'mb-4 text-sm';}}, duration); }
}

    

// --- Auth Context Ready Handler ---
function authContextIsReady() {
    if (isAuthContextReady) return;
    console.log("audio_admin.js: Authentication context is now marked as ready.");
    isAuthContextReady = true;
    initializePage();
}

// --- Event Listeners ---
// Listener for when the authentication context is ready
// --- Admin Toolbar Button Handlers ---
function setupAdminToolbarButtons() {
    const switchUserButton = document.getElementById('switch-user-button');
    const logoutButton = document.getElementById('logout-button');

    function handleSwitchUser() {
        console.log("Switching user profile. Clearing session and redirecting to auth page for profile selection.");
        // Only set flag to prevent auto-proceed with default user - keep user authenticated
        localStorage.setItem('bravoSkipDefaultUser', 'true');
        console.log('Set bravoSkipDefaultUser flag for profile selection');
        sessionStorage.clear();
        
        // Small delay to ensure localStorage is written before navigation
        setTimeout(() => {
            window.location.href = 'auth.html';
        }, 100);
    }

    function handleLogout() {
        console.log("Logging out. Clearing session and redirecting to auth page for login.");
        // Set both flags to prevent automatic re-login and auto-profile selection
        localStorage.setItem('bravoIntentionalLogout', 'true');
        localStorage.setItem('bravoSkipDefaultUser', 'true');
        console.log('Set bravoIntentionalLogout and bravoSkipDefaultUser flags');
        sessionStorage.clear();
        
        // Small delay to ensure localStorage is written before navigation
        setTimeout(() => {
            window.location.href = 'auth.html';
        }, 100);
    }

    if (switchUserButton) {
        switchUserButton.addEventListener('click', handleSwitchUser);
        console.log("admin_audit_report.js: Switch User button event listener added");
    }
    if (logoutButton) {
        logoutButton.addEventListener('click', handleLogout);
        console.log("admin_audit_report.js: Logout button event listener added");
    }
}

document.addEventListener('adminUserContextReady', () => {
    console.log("user_diary_admin.js: 'adminUserContextReady' event received.");
    authContextIsReady();
});

if (window.adminContextInitializedByInlineScript === true) {
    console.log("user_diary_admin.js: Global flag 'adminContextInitializedByInlineScript' was already true.");
    authContextIsReady();
}

document.addEventListener('DOMContentLoaded', () => {
    console.log("user_diary_admin.js: DOMContentLoaded event.");
    isDomContentLoaded = true;
    initializePage();
    setupAdminToolbarButtons(); // Add toolbar button functionality
});

// ── Tap Interface Report Functions ─────────────────────────────────────────

let tapBoardChartType = 'bar';
let lastTapBoardData = [];
let tapBoardChartInstance = null;
let tapButtonChartInstance = null;
let _cachedRawTapData = null; // raw activity log cached after fetch-report runs

async function detectInterfaceModeAndConfigureReports() {
    try {
        const r = await window.authenticatedFetch('/api/settings', { method: 'GET' });
        if (!r.ok) return;
        const settings = await r.json();
        const isTap = !!settings.useTapInterface;
        currentUserIsTap = isTap;
        const tapSection = document.getElementById('tap-reports-section');
        if (tapSection) tapSection.classList.toggle('hidden', !isTap);
        const scanGlobal = document.getElementById('scan-global-activity-section');
        if (scanGlobal) scanGlobal.classList.toggle('hidden', isTap);
        const scanPageButton = document.getElementById('scan-page-button-section');
        if (scanPageButton) scanPageButton.classList.toggle('hidden', isTap);
        // Hide scan-only columns in the Raw Data table for tap users
        const rawTable = document.querySelector('#rawDataTableContainer table');
        if (rawTable) rawTable.classList.toggle('tap-mode', isTap);
        if (isTap) populateTapBoardSelector();
    } catch (_) {}
}

async function populateTapBoardSelector() {
    const sel = document.getElementById('tapBoardSelectorDropdown');
    if (!sel) return;
    try {
        const r = await window.authenticatedFetch('/api/audit/reports/tap-board-names', { method: 'GET' });
        if (!r.ok) return;
        const names = await r.json();
        sel.innerHTML = '<option value="">Select a board…</option>' +
            names.map(n => `<option value="${n}">${n}</option>`).join('');
    } catch (_) {
        sel.innerHTML = '<option value="">Could not load boards</option>';
    }
}

function _drillIntoTapBoard(pageName) {
    const sel = document.getElementById('tapBoardSelectorDropdown');
    if (sel) {
        sel.value = pageName;
        sel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setTimeout(() => fetchAndRenderTapButtonActivity(pageName), 300);
}

async function fetchAndRenderTapBoardActivity() {
    const statusEl = document.getElementById('tapBoardReportStatus');
    const list = document.getElementById('tapBoardActivityList');
    if (statusEl) statusEl.textContent = 'Loading…';
    if (list) list.innerHTML = '<li>Loading…</li>';
    try {
        const r = await window.authenticatedFetch(`/api/audit/reports/tap-board-activity${_getDateRangeQueryString()}`, { method: 'GET' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        lastTapBoardData = data;
        const active = data.filter(d => d.clicks > 0);
        renderTapBoardChart(active, tapBoardChartType);
        if (list) {
            list.innerHTML = '';
            if (active.length) {
                active.forEach(d => {
                    const li = document.createElement('li');
                    li.innerHTML = `<strong>${d.page_name}</strong>: ${d.clicks} click${d.clicks !== 1 ? 's' : ''}`;
                    li.classList.add('cursor-pointer', 'hover:text-blue-600', 'hover:underline');
                    li.title = 'Click to view button activity for this page';
                    li.addEventListener('click', () => _drillIntoTapBoard(d.page_name));
                    list.appendChild(li);
                });
            } else {
                list.innerHTML = '<li class="text-gray-500">No activity recorded yet.</li>';
            }
        }
        if (statusEl) statusEl.textContent = `${active.length} page(s) with activity (${data.length} total). Click a page to view button details.`;
    } catch (e) {
        if (statusEl) { statusEl.textContent = `Error: ${e.message}`; statusEl.className = 'mb-4 text-sm text-red-600'; }
    }
}

function renderTapBoardChart(data, type) {
    const canvas = document.getElementById('tapBoardActivityChart');
    if (!canvas) return;
    if (tapBoardChartInstance) { tapBoardChartInstance.destroy(); tapBoardChartInstance = null; }
    const labels = data.map(d => d.page_name);
    const values = data.map(d => d.clicks);
    const colors = labels.map((_, i) => `hsl(${(i * 47) % 360}, 65%, 55%)`);

    const handleTapChartClick = (event, elements) => {
        if (elements.length > 0) {
            const index = elements[0].index;
            const pageName = data[index] && data[index].page_name;
            if (pageName) _drillIntoTapBoard(pageName);
        }
    };

    tapBoardChartInstance = new Chart(canvas.getContext('2d'), {
        type,
        data: { labels, datasets: [{ label: 'Clicks', data: values, backgroundColor: colors, borderColor: colors.map(c => c.replace('55%', '40%')), borderWidth: 1 }] },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            onClick: handleTapChartClick,
            onHover: (event, elements) => {
                event.native.target.style.cursor = elements.length > 0 ? 'pointer' : 'default';
            },
            plugins: {
                legend: { display: type === 'pie' },
                title: {
                    display: true,
                    text: type === 'pie' ? 'Click a slice to view button activity' : 'Click a bar to view button activity'
                }
            }
        },
    });
}

async function fetchAndRenderTapButtonActivity(overrideBoardName) {
    const sel = document.getElementById('tapBoardSelectorDropdown');
    const statusEl = document.getElementById('tapButtonReportStatus');
    const boardName = overrideBoardName || (sel ? sel.value : '');
    if (overrideBoardName && sel) sel.value = overrideBoardName;
    if (!boardName) {
        if (statusEl) { statusEl.textContent = 'Please select a page first.'; statusEl.className = 'mb-4 text-sm text-amber-600'; }
        return;
    }
    if (statusEl) { statusEl.textContent = 'Loading…'; statusEl.className = 'mb-4 text-sm'; }

    // Reset filter state and hide summary while loading
    activeButtonFilter = null;
    document.getElementById('buttonActivityFilterBadge')?.classList.add('hidden');
    document.getElementById('buttonActivitySummarySection')?.classList.add('hidden');

    try {
        // Fetch aggregated button data for this page
        const r = await window.authenticatedFetch(
            `/api/audit/reports/page-button-activity/${encodeURIComponent(boardName)}${_getDateRangeQueryString()}`,
            { method: 'GET' }
        );
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        // Exclude 0-click "Defined Static" scan entries that bleed through when board names match
        const tapData = data.filter(d => !(d.source_type === 'Defined Static' && d.clicks === 0));
        currentButtonActivityData = tapData;

        // Fetch raw log entries for this page (for pool page stats and pool_page filtering)
        const rawR = await window.authenticatedFetch(
            `/api/audit/activity-report${_getDateRangeQueryString()}`,
            { method: 'GET' }
        );
        const rawAll = rawR.ok ? await rawR.json() : [];
        currentPageRawEntries = rawAll.filter(e =>
            (e.page_name || '').trim().toLowerCase() === boardName.trim().toLowerCase()
        );

        // Render summary cards
        _renderButtonTypeSummary(tapData);
        _renderPoolPageSummary(currentPageRawEntries);
        document.getElementById('buttonActivitySummarySection')?.classList.remove('hidden');

        // Render chart + list (unfiltered)
        _renderButtonActivityView(null);

        if (statusEl) { statusEl.textContent = `${tapData.length} button(s) on "${boardName}".`; statusEl.className = 'mb-4 text-sm text-green-600'; }
    } catch (e) {
        if (statusEl) { statusEl.textContent = `Error: ${e.message}`; statusEl.className = 'mb-4 text-sm text-red-600'; }
    }
}

// --- Button Activity: type classification helper ---
function _normalizeButtonType(item) {
    return item.source_type === 'Dynamic' ? 'Dynamic' : 'Static';
}

// Re-renders the button chart + list using currentButtonActivityData / currentPageRawEntries
function _renderButtonActivityView(filter) {
    let displayData;
    if (!filter) {
        displayData = currentButtonActivityData;
    } else if (filter.dim === 'type') {
        displayData = currentButtonActivityData.filter(d => _normalizeButtonType(d) === filter.value);
    } else if (filter.dim === 'pool_page') {
        const target = filter.value;
        const filtered = currentPageRawEntries.filter(e => e.pool_page === target);
        const countMap = {}, typeMap = {};
        filtered.forEach(e => {
            const t = e.button_text || '';
            countMap[t] = (countMap[t] || 0) + 1;
            if (!typeMap[t]) typeMap[t] = e.is_llm_generated ? 'Dynamic' : 'Static';
        });
        displayData = Object.entries(countMap)
            .map(([button_text, clicks]) => ({ button_text, clicks, source_type: typeMap[button_text] || '' }))
            .sort((a, b) => b.clicks - a.clicks);
    }

    if (tapButtonChartInstance) { tapButtonChartInstance.destroy(); tapButtonChartInstance = null; }
    const canvas = document.getElementById('tapButtonActivityChart');
    if (canvas && displayData.length) {
        const labels = displayData.map(d => d.button_text);
        const values = displayData.map(d => d.clicks);
        const colors = labels.map((_, i) => `hsl(${(i * 53 + 200) % 360}, 60%, 55%)`);
        const isPie = tapButtonChartType === 'pie';
        tapButtonChartInstance = new Chart(canvas.getContext('2d'), {
            type: tapButtonChartType,
            data: { labels, datasets: [{ label: 'Clicks', data: values, backgroundColor: colors }] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: isPie } },
                ...(isPie ? {} : {
                    scales: {
                        x: { ticks: { maxRotation: 45 } },
                        y: { ticks: { stepSize: 1, precision: 0, callback: v => Number.isInteger(v) ? v : null } }
                    }
                }),
            },
        });
    }
    const list = document.getElementById('tapButtonActivityList');
    if (list) {
        list.innerHTML = displayData.length
            ? displayData.map(d => `<li><strong>${d.button_text}</strong>: ${d.clicks}${d.source_type ? ` — <span class="text-gray-500 text-xs">${d.source_type}</span>` : ''}</li>`).join('')
            : '<li class="text-gray-500">No button activity for this filter.</li>';
    }
}

function _renderButtonTypeSummary(data) {
    const body = document.getElementById('buttonTypeBreakdownBody');
    if (!body) return;
    const typeCounts = { Static: 0, Dynamic: 0 };
    data.forEach(d => { typeCounts[_normalizeButtonType(d)] += d.clicks; });
    const total = Object.values(typeCounts).reduce((a, b) => a + b, 0);
    body.innerHTML = '';
    ['Static', 'Dynamic'].forEach(type => {
        const count = typeCounts[type] || 0;
        const pct = total > 0 ? Math.round(count / total * 100) : 0;
        const tr = body.insertRow();
        tr.className = 'cursor-pointer hover:bg-blue-50 transition-colors';
        tr.innerHTML = `<td class="py-1 pr-4 text-sm">${type}</td><td class="py-1 pr-4 text-sm text-right font-medium">${count}</td><td class="py-1 text-sm text-right text-gray-500">${pct}%</td>`;
        tr.addEventListener('click', () => {
            const isActive = activeButtonFilter?.dim === 'type' && activeButtonFilter?.value === type;
            _applyButtonFilter(isActive ? null : { dim: 'type', value: type });
        });
    });
}

function _renderPoolPageSummary(entries) {
    const body = document.getElementById('poolPageBreakdownBody');
    const noteEl = document.getElementById('poolPageNote');
    if (!body) return;

    // entries are already navigation-filtered by the server; just find ones with pool_page tracked
    const trackedEntries = entries.filter(e => e.pool_page !== undefined && e.pool_page !== null);
    if (noteEl) {
        noteEl.textContent = trackedEntries.length > 0
            ? 'Click a row to filter the chart below.'
            : 'Pool page tracking not yet available. Update the app to enable this.';
    }

    const pageCounts = {};
    trackedEntries.forEach(e => { pageCounts[e.pool_page] = (pageCounts[e.pool_page] || 0) + 1; });
    const total = Object.values(pageCounts).reduce((a, b) => a + b, 0);
    const sortedPages = Object.keys(pageCounts).map(Number).sort((a, b) => a - b);

    body.innerHTML = '';
    if (!sortedPages.length) {
        body.innerHTML = '<tr><td colspan="3" class="text-sm text-gray-400 py-2">No data yet.</td></tr>';
        return;
    }
    sortedPages.forEach(pg => {
        const count = pageCounts[pg];
        const pct = total > 0 ? Math.round(count / total * 100) : 0;
        const label = pg === 1 ? 'Page 1 (default)' : `Page ${pg}`;
        const tr = body.insertRow();
        tr.className = 'cursor-pointer hover:bg-blue-50 transition-colors';
        tr.innerHTML = `<td class="py-1 pr-4 text-sm">${label}</td><td class="py-1 pr-4 text-sm text-right font-medium">${count}</td><td class="py-1 text-sm text-right text-gray-500">${pct}%</td>`;
        tr.addEventListener('click', () => {
            const isActive = activeButtonFilter?.dim === 'pool_page' && activeButtonFilter?.value === pg;
            _applyButtonFilter(isActive ? null : { dim: 'pool_page', value: pg });
        });
    });
}

function _applyButtonFilter(filter) {
    activeButtonFilter = filter;
    const badge = document.getElementById('buttonActivityFilterBadge');
    const filterText = document.getElementById('buttonActivityFilterText');
    if (badge && filterText) {
        if (filter) {
            filterText.textContent = filter.dim === 'type' ? filter.value
                : (filter.value === 1 ? 'Page 1 (default)' : `Page ${filter.value}`);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
    // Highlight active row in type summary
    const typeBody = document.getElementById('buttonTypeBreakdownBody');
    if (typeBody) {
        const types = ['Static', 'Dynamic'];
        typeBody.querySelectorAll('tr').forEach((tr, i) => {
            tr.classList.toggle('bg-blue-100', filter?.dim === 'type' && filter.value === types[i]);
        });
    }
    // Highlight active row in pool page summary
    const ppBody = document.getElementById('poolPageBreakdownBody');
    if (ppBody) {
        ppBody.querySelectorAll('tr').forEach(tr => {
            const label = tr.cells[0]?.textContent || '';
            const pg = label === 'Page 1 (default)' ? 1 : parseInt(label.replace('Page ', ''), 10);
            tr.classList.toggle('bg-blue-100', filter?.dim === 'pool_page' && filter.value === pg);
        });
    }
    _renderButtonActivityView(filter);
}

// Extracts the bare spoken question from page_context_prompt.
// Scan interface follow-up entries use: 'Original question: "..." Selected follow-ups so far: ...'
function _extractWakeWordQuestion(e) {
    const prompt = (e.page_context_prompt || '').trim();
    const m = prompt.match(/^Original question:\s*"(.+?)"/i);
    return m ? m[1].trim() : prompt;
}

// Returns true if a log entry is a wake word answer (not an AI query or other LLM entry)
function _isWakeWordEntry(e) {
    if (!e.is_llm_generated) return false;
    const prompt = (e.page_context_prompt || '').trim();
    if (!prompt) return false;
    // Tap interface: interface_source === 'tap' with page_context_prompt set
    if (e.interface_source === 'tap') return true;
    // Scan interface: originating_button_text === 'Voice Input' marks wake word sessions
    if (e.originating_button_text === 'Voice Input') return true;
    return false;
}

// --- Wake Word Q&A Activity Report ---
async function fetchAndRenderWakeWordActivity() {
    const statusEl = document.getElementById('wakeWordReportStatus');
    const questionsContainer = document.getElementById('wakeWordQuestionsContainer');
    const questionsBody = document.getElementById('wakeWordQuestionsBody');
    const questionsEmpty = document.getElementById('wakeWordQuestionsEmpty');
    const answersSection = document.getElementById('wakeWordAnswersSection');
    const answersBody = document.getElementById('wakeWordAnswersBody');
    const selectedQuestionEl = document.getElementById('wakeWordSelectedQuestion');

    if (statusEl) { statusEl.textContent = 'Fetching Q&A data…'; statusEl.className = 'mb-4 text-sm'; }
    if (questionsContainer) questionsContainer.classList.add('hidden');
    if (answersSection) answersSection.classList.add('hidden');
    if (questionsEmpty) questionsEmpty.classList.add('hidden');

    const startVal = startDateInput ? startDateInput.value : null;
    const endVal = endDateInput ? endDateInput.value : null;
    let startISO, endISO;
    if (startVal && endVal) {
        startISO = new Date(startVal + 'T00:00:00').toISOString();
        endISO = new Date(endVal + 'T23:59:59').toISOString();
    } else {
        const endNow = new Date();
        const start30 = new Date(endNow.getTime() - 30 * 24 * 60 * 60 * 1000);
        startISO = start30.toISOString();
        endISO = endNow.toISOString();
    }

    try {
        const r = await window.authenticatedFetch(
            `/api/audit/activity-report?start_date=${encodeURIComponent(startISO)}&end_date=${encodeURIComponent(endISO)}`,
            { method: 'GET' }
        );
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const entries = await r.json();

        // Only actual wake word answer entries — excludes AI query prompts and other LLM entries
        const qaEntries = entries.filter(_isWakeWordEntry)
            .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        currentWakeWordEntries = qaEntries;

        if (!qaEntries.length) {
            if (statusEl) { statusEl.textContent = 'No wake word Q&A activity found in this date range.'; statusEl.className = 'mb-4 text-sm text-gray-500'; }
            if (questionsEmpty) questionsEmpty.classList.remove('hidden');
            return;
        }

        // Group answers by extracted question. Follow-up entries share the same original question
        // even though their page_context_prompt grows with conversation history.
        const sessions = []; // [{question, firstTimestamp, answers:[{timestamp, button_text}]}]
        qaEntries.forEach(e => {
            const q = _extractWakeWordQuestion(e);
            const last = sessions[sessions.length - 1];
            if (last && last.question === q) {
                last.answers.push({ timestamp: e.timestamp, button_text: e.button_text || '' });
            } else {
                sessions.push({ question: q, firstTimestamp: e.timestamp, answers: [{ timestamp: e.timestamp, button_text: e.button_text || '' }] });
            }
        });

        // Render questions table (most recent first)
        if (questionsBody) {
            questionsBody.innerHTML = '';
            [...sessions].reverse().forEach(session => {
                const row = questionsBody.insertRow();
                row.className = 'cursor-pointer hover:bg-teal-50 transition-colors';
                [new Date(session.firstTimestamp).toLocaleString(), session.question, session.answers.length].forEach(val => {
                    const cell = row.insertCell();
                    cell.className = 'table-cell';
                    cell.textContent = val;
                });
                row.addEventListener('click', () => {
                    // Highlight selected row
                    questionsBody.querySelectorAll('tr').forEach(r => r.classList.remove('bg-teal-100'));
                    row.classList.add('bg-teal-100');
                    // Populate answers table
                    if (selectedQuestionEl) selectedQuestionEl.textContent = `"${session.question}"`;
                    if (answersBody) {
                        answersBody.innerHTML = '';
                        session.answers.forEach(a => {
                            const ar = answersBody.insertRow();
                            [new Date(a.timestamp).toLocaleString(), a.button_text].forEach(val => {
                                const cell = ar.insertCell();
                                cell.className = 'table-cell';
                                cell.textContent = val;
                            });
                        });
                    }
                    if (answersSection) answersSection.classList.remove('hidden');
                });
            });
        }
        if (questionsContainer) questionsContainer.classList.remove('hidden');

        const uniqueQs = new Set(sessions.map(s => s.question)).size;
        if (statusEl) {
            statusEl.textContent = `Found ${sessions.length} session${sessions.length !== 1 ? 's' : ''} across ${uniqueQs} unique question${uniqueQs !== 1 ? 's' : ''}.`;
            statusEl.className = 'mb-4 text-sm text-green-600';
        }
    } catch (e) {
        if (statusEl) { statusEl.textContent = `Error: ${e.message}`; statusEl.className = 'mb-4 text-sm text-red-600'; }
    }
}


// --- AI Clinical Analysis ---
let currentAiAnalysisText = '';

async function fetchAndRenderAiAnalysis() {
    const statusEl = document.getElementById('aiAnalysisStatus');
    const outputEl = document.getElementById('aiAnalysisOutput');
    const exportBtn = document.getElementById('exportAiAnalysisButton');
    const startVal = startDateInput ? startDateInput.value : null;
    const endVal = endDateInput ? endDateInput.value : null;
    if (!startVal || !endVal) {
        if (statusEl) { statusEl.textContent = 'Please set a date range first.'; statusEl.className = 'mb-4 text-sm text-amber-600'; }
        return;
    }
    const startISO = encodeURIComponent(new Date(startVal + 'T00:00:00').toISOString());
    const endISO = encodeURIComponent(new Date(endVal + 'T23:59:59').toISOString());
    if (statusEl) { statusEl.textContent = 'Analyzing data… this may take 15–30 seconds.'; statusEl.className = 'mb-4 text-sm text-blue-600'; }
    if (outputEl) outputEl.classList.add('hidden');
    if (exportBtn) exportBtn.classList.add('hidden');
    try {
        const r = await window.authenticatedFetch(`/api/audit/ai-analysis?start_date=${startISO}&end_date=${endISO}`, { method: 'GET' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        currentAiAnalysisText = data.analysis || '';
        if (outputEl) {
            outputEl.innerHTML = '';
            if (data.structured && Array.isArray(data.structured.findings)) {
                const s = data.structured;
                // Summary banner
                if (s.summary) {
                    const summaryDiv = document.createElement('div');
                    summaryDiv.style.cssText = 'background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:12px 16px;margin-bottom:16px;font-size:0.9rem;color:#0369a1;line-height:1.5;';
                    summaryDiv.textContent = s.summary;
                    outputEl.appendChild(summaryDiv);
                }
                // Table
                const table = document.createElement('table');
                table.style.cssText = 'width:100%;border-collapse:collapse;font-size:0.85rem;';
                const thead = document.createElement('thead');
                thead.innerHTML = `<tr style="background:#7c3aed;color:white;">
                    <th style="padding:10px 12px;text-align:left;width:28%;border-radius:6px 0 0 0;">Activity</th>
                    <th style="padding:10px 12px;text-align:left;width:36%;">Observation</th>
                    <th style="padding:10px 12px;text-align:left;width:36%;border-radius:0 6px 0 0;">Recommendation</th>
                </tr>`;
                table.appendChild(thead);
                const tbody = document.createElement('tbody');
                s.findings.forEach((f, i) => {
                    const tr = document.createElement('tr');
                    tr.style.cssText = `background:${i % 2 === 0 ? '#ffffff' : '#f9fafb'};border-bottom:1px solid #e5e7eb;`;
                    const esc = t => (t || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
                    tr.innerHTML = `
                        <td style="padding:10px 12px;vertical-align:top;color:#374151;">${esc(f.activity)}</td>
                        <td style="padding:10px 12px;vertical-align:top;color:#374151;">${esc(f.observation)}</td>
                        <td style="padding:10px 12px;vertical-align:top;color:#374151;font-weight:500;">${esc(f.recommendation)}</td>`;
                    tbody.appendChild(tr);
                });
                table.appendChild(tbody);
                const wrapper = document.createElement('div');
                wrapper.style.cssText = 'border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;';
                wrapper.appendChild(table);
                outputEl.appendChild(wrapper);
            } else {
                // Fallback: plain text
                const pre = document.createElement('pre');
                pre.style.cssText = 'white-space:pre-wrap;font-size:0.85rem;color:#374151;line-height:1.6;';
                pre.textContent = currentAiAnalysisText;
                outputEl.appendChild(pre);
            }
            outputEl.classList.remove('hidden');
        }
        if (exportBtn) exportBtn.classList.remove('hidden');
        if (statusEl) { statusEl.textContent = 'Analysis complete.'; statusEl.className = 'mb-4 text-sm text-green-600'; }
    } catch (e) {
        if (statusEl) { statusEl.textContent = `Error: ${e.message}`; statusEl.className = 'mb-4 text-sm text-red-600'; }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('fetchAiAnalysisButton');
    if (btn) btn.addEventListener('click', fetchAndRenderAiAnalysis);
    const exportBtn = document.getElementById('exportAiAnalysisButton');
    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            if (!currentAiAnalysisText) return;
            // Try to export as CSV if structured data is available
            const outputEl = document.getElementById('aiAnalysisOutput');
            const table = outputEl ? outputEl.querySelector('table') : null;
            if (table) {
                const rows = [['Activity', 'Observation', 'Recommendation']];
                table.querySelectorAll('tbody tr').forEach(tr => {
                    const cells = tr.querySelectorAll('td');
                    rows.push([cells[0]?.textContent || '', cells[1]?.textContent || '', cells[2]?.textContent || '']);
                });
                const csv = rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
                const blob = new Blob([csv], { type: 'text/csv' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'ai_clinical_analysis.csv';
                a.click();
                URL.revokeObjectURL(a.href);
            } else {
                const blob = new Blob([currentAiAnalysisText], { type: 'text/plain' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'ai_clinical_analysis.txt';
                a.click();
                URL.revokeObjectURL(a.href);
            }
        });
    }
});
