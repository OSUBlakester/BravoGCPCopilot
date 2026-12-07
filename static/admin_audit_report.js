// --- Global Flags ---
let isAuthContextReady = false;
let isDomContentLoaded = false;

function _getDateRangeQueryString() {
    const start = startDateInput ? startDateInput.value : null;
    const end = endDateInput ? endDateInput.value : null;
    if (start && end) return `?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`;
    return '';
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

        // Format for datetime-local input: YYYY-MM-DDTHH:mm
        endDateInput.value = now.toISOString().slice(0, 16);
        startDateInput.value = yesterday.toISOString().slice(0, 16);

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


        // Initialize sorting state
        let sortColumn = null;
        let sortDirection = 'asc';
        let currentReportData = []; // To store fetched data for sorting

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
    const tapSpecialReportBtn = document.getElementById('fetchTapSpecialReportButton');

    if (tapBoardReportBtn) tapBoardReportBtn.addEventListener('click', fetchAndRenderTapBoardActivity);
    if (tapBoardChartToggle) tapBoardChartToggle.addEventListener('click', () => {
        tapBoardChartType = tapBoardChartType === 'bar' ? 'pie' : 'bar';
        tapBoardChartToggle.textContent = tapBoardChartType === 'bar' ? 'Show Pie Chart' : 'Show Bar Chart';
        if (lastTapBoardData.length) renderTapBoardChart(lastTapBoardData, tapBoardChartType);
    });
    if (tapButtonReportBtn) tapButtonReportBtn.addEventListener('click', fetchAndRenderTapButtonActivity);
    if (tapSpecialReportBtn) tapSpecialReportBtn.addEventListener('click', fetchAndRenderTapSpecialActivity);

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
            document.getElementById('fetchTapSpecialReportButton'),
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

    // Convert local datetime-local input to ISO string with Z for UTC
    // The backend expects ISO format.
    const startISO = new Date(startDate).toISOString();
    const endISO = new Date(endDate).toISOString();

    if (new Date(startISO) >= new Date(endISO)) {
        showStatus("Start date must be before end date.", true);
        return;
    }

    showStatus("Fetching report...", false, 0);
    reportTableBody.innerHTML = '<tr><td colspan="7" class="table-cell text-center">Loading...</td></tr>';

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
        reportTableBody.innerHTML = `<tr><td colspan="7" class="table-cell text-center text-red-500">Error loading report: ${error.message}</td></tr>`;
    }
}

function renderReport(data, columnToSort = null, direction = 'asc') {
    reportTableBody.innerHTML = ''; // Clear previous results

    if (!Array.isArray(data) || data.length === 0) {
        reportTableBody.innerHTML = '<tr><td colspan="7" class="table-cell text-center">No data found for the selected period.</td></tr>';
        return;
    }

    // Sort data
    if (columnToSort) {
        data.sort((a, b) => {
            let valA = a[columnToSort];
            let valB = b[columnToSort];

            // Handle different data types for sorting
            if (columnToSort === 'timestamp') {
                valA = new Date(valA);
                valB = new Date(valB);
            } else if (typeof valA === 'string') {
                valA = valA.toLowerCase();
                valB = valB.toLowerCase();
            } else if (typeof valA === 'boolean') {
                valA = valA ? 1 : 0;
                valB = valB ? 1 : 0;
            }

            if (valA < valB) return direction === 'asc' ? -1 : 1;
            if (valA > valB) return direction === 'asc' ? 1 : -1;
            return 0;
        });
    } else { // Default sort by timestamp descending
        data.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    }

    data.forEach(entry => {
        const row = reportTableBody.insertRow();

        const timestampCell = row.insertCell();
        timestampCell.className = 'table-cell';
        timestampCell.textContent = new Date(entry.timestamp).toLocaleString();

        const pageNameCell = row.insertCell();
        pageNameCell.className = 'table-cell';
        pageNameCell.textContent = entry.page_name || 'N/A';

        ['button_text', 'button_summary'].forEach(key => {
            const cell = row.insertCell();
            cell.className = 'table-cell';
            cell.textContent = entry[key] || '';
        });

        row.insertCell().textContent = entry.button_type || '';
        row.insertCell().textContent = entry.is_llm_generated ? 'Yes' : 'No';
        row.insertCell().textContent = entry.originating_button_text || '';
        row.insertCell().textContent = entry.interface_source || '';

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
        'timestamp', 'page_name', 'button_text', 'button_summary',
        'button_type', 'is_llm_generated', 'originating_button_text', 'interface_source'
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
        const tapSection = document.getElementById('tap-reports-section');
        if (tapSection) tapSection.classList.toggle('hidden', !isTap);
        const scanGlobal = document.getElementById('scan-global-activity-section');
        if (scanGlobal) scanGlobal.classList.toggle('hidden', isTap);
        const scanPageButton = document.getElementById('scan-page-button-section');
        if (scanPageButton) scanPageButton.classList.toggle('hidden', isTap);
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
    const list = document.getElementById('tapButtonActivityList');
    const boardName = overrideBoardName || (sel ? sel.value : '');
    if (overrideBoardName && sel) sel.value = overrideBoardName;
    if (!boardName) { if (statusEl) { statusEl.textContent = 'Please select a page first.'; statusEl.className = 'mb-4 text-sm text-amber-600'; } return; }
    if (statusEl) { statusEl.textContent = 'Loading…'; statusEl.className = 'mb-4 text-sm'; }
    if (list) list.innerHTML = '<li>Loading…</li>';
    try {
        const r = await window.authenticatedFetch(`/api/audit/reports/page-button-activity/${encodeURIComponent(boardName)}${_getDateRangeQueryString()}`, { method: 'GET' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        if (tapButtonChartInstance) { tapButtonChartInstance.destroy(); tapButtonChartInstance = null; }
        const canvas = document.getElementById('tapButtonActivityChart');
        if (canvas && data.length) {
            const labels = data.map(d => d.button_text);
            const values = data.map(d => d.clicks);
            const colors = labels.map((_, i) => `hsl(${(i * 53 + 200) % 360}, 60%, 55%)`);
            tapButtonChartInstance = new Chart(canvas.getContext('2d'), {
                type: 'bar',
                data: { labels, datasets: [{ label: 'Clicks', data: values, backgroundColor: colors }] },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { maxRotation: 45 } } } },
            });
        }
        // Filter to tap-sourced entries only so scan clicks on same-named pages don't appear
        const tapData = data.filter(d => !d.source_type || d.source_type !== 'Defined Static' || d.clicks > 0);
        if (list) {
            list.innerHTML = data.length
                ? data.map(d => `<li><strong>${d.button_text}</strong>: ${d.clicks} — <span class="text-gray-500 text-xs">${d.source_type}</span></li>`).join('')
                : '<li class="text-gray-500">No button activity on this board yet.</li>';
        }
        if (statusEl) { statusEl.textContent = `${data.length} button(s) on "${boardName}".`; statusEl.className = 'mb-4 text-sm text-green-600'; }
    } catch (e) {
        if (statusEl) { statusEl.textContent = `Error: ${e.message}`; statusEl.className = 'mb-4 text-sm text-red-600'; }
    }
}

async function fetchAndRenderTapSpecialActivity() {
    const statusEl = document.getElementById('tapSpecialReportStatus');
    const dynamicList = document.getElementById('tapDynamicList');
    const somethingElseList = document.getElementById('tapSomethingElseList');
    if (statusEl) { statusEl.textContent = 'Fetching data…'; statusEl.className = 'mb-4 text-sm'; }

    // Use global date range if set, otherwise fall back to 30 days
    const startVal = startDateInput ? startDateInput.value : null;
    const endVal = endDateInput ? endDateInput.value : null;
    let startISO, endISO, rangeLabel;
    if (startVal && endVal) {
        startISO = new Date(startVal).toISOString();
        endISO = new Date(endVal).toISOString();
        rangeLabel = 'the selected date range';
    } else {
        const endNow = new Date();
        const start30 = new Date(endNow.getTime() - 30 * 24 * 60 * 60 * 1000);
        startISO = start30.toISOString();
        endISO = endNow.toISOString();
        rangeLabel = 'the last 30 days';
    }

    try {
        const r = await window.authenticatedFetch(
            `/api/audit/activity-report?start_date=${encodeURIComponent(startISO)}&end_date=${encodeURIComponent(endISO)}`,
            { method: 'GET' }
        );
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const entries = await r.json();

        // Dynamic / phrase clicks and More Options clicks grouped by page
        const dynamicByPage = {};
        const moreOptionsByPage = {};
        for (const e of entries) {
            const page = e.page_name || 'unknown';
            const btnTextLower = (e.button_text || '').toLowerCase();
            const isMoreOptions = e.button_type === 'something_else' ||
                btnTextLower === 'something else' ||
                btnTextLower === 'more options';
            if (isMoreOptions) {
                moreOptionsByPage[page] = (moreOptionsByPage[page] || 0) + 1;
            } else if (e.is_llm_generated || e.button_type === 'dynamic' || e.button_type === 'phrase') {
                dynamicByPage[page] = (dynamicByPage[page] || 0) + 1;
            }
        }

        const toSortedList = (map) => Object.entries(map).sort((a, b) => b[1] - a[1]);

        if (dynamicList) {
            const rows = toSortedList(dynamicByPage);
            dynamicList.innerHTML = rows.length
                ? rows.map(([b, c]) => `<li><strong>${b}</strong>: ${c}</li>`).join('')
                : `<li class="text-gray-500">No dynamic/phrase clicks in ${rangeLabel}.</li>`;
        }
        if (somethingElseList) {
            const rows = toSortedList(moreOptionsByPage);
            somethingElseList.innerHTML = rows.length
                ? rows.map(([b, c]) => `<li><strong>${b}</strong>: ${c}</li>`).join('')
                : `<li class="text-gray-500">No "More Options" clicks in ${rangeLabel}.</li>`;
        }
        if (statusEl) { statusEl.textContent = `Analyzed ${entries.length} entries from ${rangeLabel}.`; statusEl.className = 'mb-4 text-sm text-green-600'; }
    } catch (e) {
        if (statusEl) { statusEl.textContent = `Error: ${e.message}`; statusEl.className = 'mb-4 text-sm text-red-600'; }
    }
}

// --- Wake Word Q&A Activity Report ---
async function fetchAndRenderWakeWordActivity() {
    const statusEl = document.getElementById('wakeWordReportStatus');
    const tableContainer = document.getElementById('wakeWordTableContainer');
    const tableBody = document.getElementById('wakeWordTableBody');
    const summaryContainer = document.getElementById('wakeWordSummaryContainer');
    const summaryList = document.getElementById('wakeWordSummaryList');

    if (statusEl) { statusEl.textContent = 'Fetching Q&A data…'; statusEl.className = 'mb-4 text-sm'; }
    if (tableContainer) tableContainer.classList.add('hidden');
    if (summaryContainer) summaryContainer.classList.add('hidden');

    const startVal = startDateInput ? startDateInput.value : null;
    const endVal = endDateInput ? endDateInput.value : null;
    let startISO, endISO;
    if (startVal && endVal) {
        startISO = new Date(startVal).toISOString();
        endISO = new Date(endVal).toISOString();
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

        // Filter for wake word Q&A: LLM-generated entries with a non-empty context prompt (the question)
        const qaEntries = entries.filter(e =>
            e.is_llm_generated &&
            e.page_context_prompt &&
            typeof e.page_context_prompt === 'string' &&
            e.page_context_prompt.trim()
        ).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        if (!qaEntries.length) {
            if (statusEl) { statusEl.textContent = 'No wake word Q&A activity found in this date range.'; statusEl.className = 'mb-4 text-sm text-gray-500'; }
            return;
        }

        // Render detail table
        if (tableBody) {
            tableBody.innerHTML = '';
            qaEntries.forEach(e => {
                const row = tableBody.insertRow();
                [new Date(e.timestamp).toLocaleString(), e.page_context_prompt || '', e.button_text || '', e.page_name || ''].forEach(text => {
                    const cell = row.insertCell();
                    cell.className = 'table-cell';
                    cell.textContent = text;
                });
            });
        }
        if (tableContainer) tableContainer.classList.remove('hidden');

        // Build summary grouped by question
        if (summaryList) {
            const questionGroups = {};
            qaEntries.forEach(e => {
                const q = e.page_context_prompt.trim();
                if (!questionGroups[q]) questionGroups[q] = [];
                questionGroups[q].push(e.button_text || '(no answer)');
            });

            summaryList.innerHTML = '';
            Object.entries(questionGroups).forEach(([q, answers]) => {
                const answerCounts = {};
                answers.forEach(a => { answerCounts[a] = (answerCounts[a] || 0) + 1; });
                const sortedAnswers = Object.entries(answerCounts).sort((a, b) => b[1] - a[1]);
                const item = document.createElement('div');
                item.className = 'mb-3 p-3 bg-white border border-gray-200 rounded-lg';
                item.innerHTML = `
                    <p class="font-semibold text-gray-800 mb-1 text-sm">${q}</p>
                    <ul class="text-xs text-gray-600 space-y-0.5 ml-3">
                        ${sortedAnswers.map(([ans, cnt]) => `<li>• ${ans}${cnt > 1 ? ` <span class="text-gray-400">(×${cnt})</span>` : ''}</li>`).join('')}
                    </ul>
                `;
                summaryList.appendChild(item);
            });
        }
        if (summaryContainer) summaryContainer.classList.remove('hidden');

        const uniqueQs = new Set(qaEntries.map(e => e.page_context_prompt.trim())).size;
        if (statusEl) {
            statusEl.textContent = `Found ${qaEntries.length} Q&A interaction${qaEntries.length !== 1 ? 's' : ''} across ${uniqueQs} unique question${uniqueQs !== 1 ? 's' : ''}.`;
            statusEl.className = 'mb-4 text-sm text-green-600';
        }
    } catch (e) {
        if (statusEl) { statusEl.textContent = `Error: ${e.message}`; statusEl.className = 'mb-4 text-sm text-red-600'; }
    }
}

