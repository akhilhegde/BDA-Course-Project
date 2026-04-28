/**
 * Uber Ride Fare Predictor — Enhanced Dashboard
 * Chart.js analytics, animated KPIs, theme toggle, fare comparison
 */

// ============ State ============
let predictionHistory = [];
let chartInstances = {};
let dashboardData = null;

// ============ Chart.js Defaults ============
function getChartColors() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
        grid: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
        text: isDark ? '#94a3b8' : '#64748b',
        tooltipBg: isDark ? '#1e293b' : '#ffffff',
        tooltipText: isDark ? '#e2e8f0' : '#1e293b',
        tooltipBorder: isDark ? '#334155' : '#e2e8f0',
    };
}

const PALETTE = {
    blue: '#3b82f6',
    purple: '#8b5cf6',
    teal: '#14b8a6',
    pink: '#ec4899',
    amber: '#f59e0b',
    green: '#22c55e',
    red: '#ef4444',
    indigo: '#6366f1',
    cyan: '#06b6d4',
    orange: '#f97316',
};

const GRADIENT_PAIRS = [
    ['#3b82f6', '#8b5cf6'],
    ['#06b6d4', '#3b82f6'],
    ['#8b5cf6', '#ec4899'],
    ['#14b8a6', '#22c55e'],
    ['#f59e0b', '#f97316'],
];

function createGradient(ctx, color1, color2, vertical = true) {
    const gradient = vertical
        ? ctx.createLinearGradient(0, 0, 0, 300)
        : ctx.createLinearGradient(0, 0, 300, 0);
    gradient.addColorStop(0, color1 + 'cc');
    gradient.addColorStop(1, color2 + '33');
    return gradient;
}

// ============ Utility ============
function formatNumber(num) {
    if (num >= 10_000_000) return (num / 10_000_000).toFixed(1) + 'Cr';
    if (num >= 100_000) return (num / 100_000).toFixed(1) + 'L';
    if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M';
    if (num >= 1_000) return (num / 1_000).toFixed(0) + 'K';
    return num.toString();
}

function formatCurrency(num) {
    if (num >= 10_000_000) return '₹' + (num / 10_000_000).toFixed(2) + ' Cr';
    if (num >= 100_000) return '₹' + (num / 100_000).toFixed(1) + ' Lakh';
    return '₹' + num.toLocaleString('en-IN');
}

// ============ Animated Counter ============
function animateCounter(element, target, prefix = '', suffix = '', duration = 1200) {
    const isDecimal = String(target).includes('.');
    const start = 0;
    const startTime = performance.now();

    element.classList.add('counting');

    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = start + (target - start) * eased;

        if (isDecimal) {
            element.textContent = prefix + current.toFixed(4) + suffix;
        } else if (target >= 1000) {
            element.textContent = prefix + formatNumber(current) + suffix;
        } else {
            element.textContent = prefix + Math.round(current) + suffix;
        }

        if (progress < 1) {
            requestAnimationFrame(update);
        } else {
            element.classList.remove('counting');
            if (isDecimal) {
                element.textContent = prefix + target.toFixed(4) + suffix;
            } else if (target >= 1000) {
                element.textContent = prefix + formatNumber(target) + suffix;
            } else {
                element.textContent = prefix + target + suffix;
            }
        }
    }

    requestAnimationFrame(update);
}

// ============ Load & Display Stats ============
async function loadDashboard() {
    try {
        const res = await fetch('/api/all-data');
        const data = await res.json();
        dashboardData = data;

        const s = data.stats;
        const ml = data.ml_metrics;

        // Animated KPIs
        animateCounter(document.getElementById('stat-accuracy'), 96.0, '', '%');
        animateCounter(document.getElementById('stat-r2'), ml.linear_regression.r2, '', '');
        animateCounter(document.getElementById('stat-total'), s.total_bookings, '', '');
        animateCounter(document.getElementById('stat-completed'), s.completed_bookings, '', '');
        animateCounter(document.getElementById('stat-revenue'), s.total_revenue, '₹', '');
        animateCounter(document.getElementById('stat-avg-dist'), s.avg_distance, '', ' km');

        // Render charts
        renderAllCharts(data);

    } catch (err) {
        console.error('Failed to load dashboard:', err);
    }
}

// ============ Charts ============
function getDefaultOptions(title, type = 'bar') {
    const colors = getChartColors();
    return {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: colors.tooltipBg,
                titleColor: colors.tooltipText,
                bodyColor: colors.tooltipText,
                borderColor: colors.tooltipBorder,
                borderWidth: 1,
                cornerRadius: 8,
                padding: 12,
                titleFont: { family: 'Inter', weight: '600' },
                bodyFont: { family: 'Inter' },
            },
        },
        scales: type !== 'doughnut' && type !== 'pie' ? {
            x: {
                ticks: { color: colors.text, font: { family: 'Inter', size: 11 } },
                grid: { color: colors.grid },
            },
            y: {
                ticks: { color: colors.text, font: { family: 'Inter', size: 11 } },
                grid: { color: colors.grid },
            },
        } : undefined,
    };
}

function renderAllCharts(data) {
    // Destroy existing charts
    Object.values(chartInstances).forEach(c => c.destroy());
    chartInstances = {};

    const charts = data.charts;

    // 1. Monthly Bookings — Area Line
    chartInstances.monthlyBookings = new Chart(
        document.getElementById('chart-monthly-bookings').getContext('2d'),
        {
            type: 'line',
            data: {
                labels: charts.monthly_bookings.labels,
                datasets: [{
                    data: charts.monthly_bookings.values,
                    borderColor: PALETTE.blue,
                    backgroundColor: createGradient(
                        document.getElementById('chart-monthly-bookings').getContext('2d'),
                        PALETTE.blue, PALETTE.purple
                    ),
                    fill: true,
                    tension: 0.4,
                    pointRadius: 4,
                    pointBackgroundColor: PALETTE.blue,
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    borderWidth: 2.5,
                }],
            },
            options: getDefaultOptions(),
        }
    );

    // 2. Monthly Revenue — Bar gradient
    chartInstances.monthlyRevenue = new Chart(
        document.getElementById('chart-monthly-revenue').getContext('2d'),
        {
            type: 'bar',
            data: {
                labels: charts.monthly_revenue.labels,
                datasets: [{
                    data: charts.monthly_revenue.values,
                    backgroundColor: charts.monthly_revenue.values.map((_, i) => {
                        const hue = 210 + (i * 8);
                        return `hsla(${hue}, 80%, 55%, 0.8)`;
                    }),
                    borderRadius: 6,
                    borderSkipped: false,
                }],
            },
            options: {
                ...getDefaultOptions(),
                scales: {
                    ...getDefaultOptions().scales,
                    y: {
                        ...getDefaultOptions().scales.y,
                        ticks: {
                            ...getDefaultOptions().scales.y.ticks,
                            callback: v => formatCurrency(v),
                        },
                    },
                },
            },
        }
    );

    // 3. Vehicle Revenue — Horizontal Bar
    chartInstances.vehicleRevenue = new Chart(
        document.getElementById('chart-vehicle-revenue').getContext('2d'),
        {
            type: 'bar',
            data: {
                labels: charts.vehicle_revenue.labels,
                datasets: [{
                    data: charts.vehicle_revenue.values,
                    backgroundColor: [
                        PALETTE.blue, PALETTE.purple, PALETTE.teal,
                        PALETTE.pink, PALETTE.amber, PALETTE.cyan, PALETTE.indigo,
                    ],
                    borderRadius: 6,
                    borderSkipped: false,
                }],
            },
            options: {
                ...getDefaultOptions(),
                indexAxis: 'y',
                scales: {
                    x: {
                        ...getDefaultOptions().scales.x,
                        ticks: {
                            ...getDefaultOptions().scales.x.ticks,
                            callback: v => formatCurrency(v),
                        },
                    },
                    y: getDefaultOptions().scales.y,
                },
            },
        }
    );

    // 4. Booking Status — Doughnut
    chartInstances.status = new Chart(
        document.getElementById('chart-status').getContext('2d'),
        {
            type: 'doughnut',
            data: {
                labels: charts.status_distribution.labels,
                datasets: [{
                    data: charts.status_distribution.values,
                    backgroundColor: [PALETTE.green, PALETTE.red, PALETTE.amber, PALETTE.purple, PALETTE.cyan],
                    borderWidth: 0,
                    hoverOffset: 8,
                }],
            },
            options: {
                ...getDefaultOptions('', 'doughnut'),
                cutout: '60%',
                plugins: {
                    ...getDefaultOptions('', 'doughnut').plugins,
                    legend: {
                        display: true,
                        position: 'bottom',
                        labels: {
                            color: getChartColors().text,
                            font: { family: 'Inter', size: 10 },
                            padding: 12,
                            usePointStyle: true,
                            pointStyleWidth: 8,
                        },
                    },
                },
            },
        }
    );

    // 5. Payment Methods — Doughnut
    chartInstances.payment = new Chart(
        document.getElementById('chart-payment').getContext('2d'),
        {
            type: 'doughnut',
            data: {
                labels: charts.payment_distribution.labels,
                datasets: [{
                    data: charts.payment_distribution.values,
                    backgroundColor: [PALETTE.blue, PALETTE.green, PALETTE.purple, PALETTE.amber, PALETTE.pink],
                    borderWidth: 0,
                    hoverOffset: 8,
                }],
            },
            options: {
                ...getDefaultOptions('', 'doughnut'),
                cutout: '60%',
                plugins: {
                    ...getDefaultOptions('', 'doughnut').plugins,
                    legend: {
                        display: true,
                        position: 'bottom',
                        labels: {
                            color: getChartColors().text,
                            font: { family: 'Inter', size: 10 },
                            padding: 12,
                            usePointStyle: true,
                            pointStyleWidth: 8,
                        },
                    },
                },
            },
        }
    );

    // 6. Risk Distribution — Doughnut
    chartInstances.risk = new Chart(
        document.getElementById('chart-risk').getContext('2d'),
        {
            type: 'doughnut',
            data: {
                labels: charts.risk_distribution.labels,
                datasets: [{
                    data: charts.risk_distribution.values,
                    backgroundColor: [PALETTE.amber, PALETTE.green, PALETTE.red],
                    borderWidth: 0,
                    hoverOffset: 8,
                }],
            },
            options: {
                ...getDefaultOptions('', 'doughnut'),
                cutout: '60%',
                plugins: {
                    ...getDefaultOptions('', 'doughnut').plugins,
                    legend: {
                        display: true,
                        position: 'bottom',
                        labels: {
                            color: getChartColors().text,
                            font: { family: 'Inter', size: 10 },
                            padding: 12,
                            usePointStyle: true,
                            pointStyleWidth: 8,
                        },
                    },
                },
            },
        }
    );

    // 7. Top Pickups — Horizontal Bar
    chartInstances.pickups = new Chart(
        document.getElementById('chart-pickups').getContext('2d'),
        {
            type: 'bar',
            data: {
                labels: charts.top_pickups.labels,
                datasets: [{
                    data: charts.top_pickups.values,
                    backgroundColor: PALETTE.teal + '99',
                    borderColor: PALETTE.teal,
                    borderWidth: 1,
                    borderRadius: 4,
                    borderSkipped: false,
                }],
            },
            options: { ...getDefaultOptions(), indexAxis: 'y' },
        }
    );

    // 8. Top Drops — Horizontal Bar
    chartInstances.drops = new Chart(
        document.getElementById('chart-drops').getContext('2d'),
        {
            type: 'bar',
            data: {
                labels: charts.top_drops.labels,
                datasets: [{
                    data: charts.top_drops.values,
                    backgroundColor: PALETTE.purple + '99',
                    borderColor: PALETTE.purple,
                    borderWidth: 1,
                    borderRadius: 4,
                    borderSkipped: false,
                }],
            },
            options: { ...getDefaultOptions(), indexAxis: 'y' },
        }
    );

    // 9. Distance Histogram
    chartInstances.distanceHist = new Chart(
        document.getElementById('chart-distance-hist').getContext('2d'),
        {
            type: 'bar',
            data: {
                labels: charts.distance_histogram.labels,
                datasets: [{
                    data: charts.distance_histogram.values,
                    backgroundColor: PALETTE.cyan + '88',
                    borderColor: PALETTE.cyan,
                    borderWidth: 1,
                    borderRadius: 3,
                    borderSkipped: false,
                }],
            },
            options: getDefaultOptions(),
        }
    );

    // 10. Value Histogram
    chartInstances.valueHist = new Chart(
        document.getElementById('chart-value-hist').getContext('2d'),
        {
            type: 'bar',
            data: {
                labels: charts.value_histogram.labels,
                datasets: [{
                    data: charts.value_histogram.values,
                    backgroundColor: PALETTE.pink + '88',
                    borderColor: PALETTE.pink,
                    borderWidth: 1,
                    borderRadius: 3,
                    borderSkipped: false,
                }],
            },
            options: {
                ...getDefaultOptions(),
                scales: {
                    ...getDefaultOptions().scales,
                    x: {
                        ...getDefaultOptions().scales.x,
                        ticks: {
                            ...getDefaultOptions().scales.x.ticks,
                            maxRotation: 45,
                            minRotation: 45,
                        },
                    },
                },
            },
        }
    );

    // 11. Customer Cancel Reasons — Bar
    chartInstances.custCancel = new Chart(
        document.getElementById('chart-cust-cancel').getContext('2d'),
        {
            type: 'bar',
            data: {
                labels: charts.customer_cancel_reasons.labels.map(l => l.length > 25 ? l.substring(0, 25) + '…' : l),
                datasets: [{
                    data: charts.customer_cancel_reasons.values,
                    backgroundColor: PALETTE.red + '88',
                    borderColor: PALETTE.red,
                    borderWidth: 1,
                    borderRadius: 4,
                    borderSkipped: false,
                }],
            },
            options: getDefaultOptions(),
        }
    );

    // 12. Driver Cancel Reasons — Bar
    chartInstances.driverCancel = new Chart(
        document.getElementById('chart-driver-cancel').getContext('2d'),
        {
            type: 'bar',
            data: {
                labels: charts.driver_cancel_reasons.labels.map(l => l.length > 25 ? l.substring(0, 25) + '…' : l),
                datasets: [{
                    data: charts.driver_cancel_reasons.values,
                    backgroundColor: PALETTE.orange + '88',
                    borderColor: PALETTE.orange,
                    borderWidth: 1,
                    borderRadius: 4,
                    borderSkipped: false,
                }],
            },
            options: getDefaultOptions(),
        }
    );

    // 13. Quarterly Bookings — Bar
    chartInstances.quarterly = new Chart(
        document.getElementById('chart-quarterly').getContext('2d'),
        {
            type: 'bar',
            data: {
                labels: charts.quarterly_bookings.labels,
                datasets: [{
                    data: charts.quarterly_bookings.values,
                    backgroundColor: [
                        PALETTE.blue + 'cc', PALETTE.purple + 'cc',
                        PALETTE.teal + 'cc', PALETTE.pink + 'cc',
                    ],
                    borderRadius: 8,
                    borderSkipped: false,
                    barPercentage: 0.5,
                }],
            },
            options: getDefaultOptions(),
        }
    );
}

// ============ Prediction ============
document.getElementById('btn-predict').addEventListener('click', async () => {
    const input = document.getElementById('ride-distance');
    const distance = parseFloat(input.value);
    if (!distance || distance <= 0) {
        input.focus();
        input.style.borderColor = '#ef4444';
        setTimeout(() => input.style.borderColor = '', 1000);
        return;
    }

    const vehicleType = document.getElementById('vehicle-type').value;
    const btn = document.getElementById('btn-predict');
    btn.textContent = 'Predicting...';
    btn.disabled = true;

    try {
        // Main prediction
        const res = await fetch('/api/predict', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ride_distance: distance, vehicle_type: vehicleType || null })
        });
        const result = await res.json();

        document.getElementById('res-fare').textContent = '₹' + result.predicted_fare.toFixed(2);
        document.getElementById('res-vehicle').textContent = result.vehicle_type;

        const riskEl = document.getElementById('res-risk');
        riskEl.textContent = result.risk_category;
        riskEl.className = 'result-value risk-' + result.risk_category.toLowerCase();

        document.getElementById('res-confidence').textContent = result.confidence + '%';
        document.getElementById('results-row').style.display = 'grid';
        document.getElementById('btn-clear').style.display = 'inline-flex';

        addToHistory(distance, vehicleType || 'ML Avg', result);

        // Fare comparison
        loadComparison(distance);

    } catch (err) {
        console.error('Prediction failed:', err);
    } finally {
        btn.innerHTML = '<span class="btn-dot"></span> Predict';
        btn.disabled = false;
    }
});

document.getElementById('ride-distance').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') document.getElementById('btn-predict').click();
});

// ============ Fare Comparison ============
async function loadComparison(distance) {
    try {
        const res = await fetch('/api/compare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ride_distance: distance })
        });
        const data = await res.json();

        const section = document.getElementById('comparison-section');
        const card = document.getElementById('comparison-card');
        section.style.display = 'block';

        const maxFare = Math.max(...data.comparisons.map(c => c.fare));
        const minFare = Math.min(...data.comparisons.map(c => c.fare));

        const vehicleIcons = {
            'Bike': '🏍️', 'Auto': '🛺', 'eBike': '⚡',
            'Go Mini': '🚗', 'Go Sedan': '🚙',
            'Premier Sedan': '💎', 'Uber XL': '🚐'
        };

        const riskClass = (r) => 'risk-' + r.toLowerCase();

        card.innerHTML = `
            <table class="comparison-table">
                <thead>
                    <tr>
                        <th>Vehicle Type</th>
                        <th>Base Fare</th>
                        <th>Per KM</th>
                        <th>Total Fare (${distance} km)</th>
                        <th>Risk</th>
                    </tr>
                </thead>
                <tbody>
                    ${data.comparisons.map(c => `
                        <tr class="${c.fare === minFare ? 'cheapest' : ''}">
                            <td>
                                <span style="margin-right:6px">${vehicleIcons[c.vehicle_type] || '🚕'}</span>
                                <strong>${c.vehicle_type}</strong>
                                ${c.fare === minFare ? '<span class="cheapest-badge">BEST VALUE</span>' : ''}
                            </td>
                            <td>₹${c.base}</td>
                            <td>₹${c.per_km}/km</td>
                            <td>
                                <strong>₹${c.fare.toFixed(2)}</strong>
                                <div class="fare-bar" style="width: ${(c.fare / maxFare * 100).toFixed(0)}%"></div>
                            </td>
                            <td><span class="${riskClass(c.risk)}" style="font-weight:600">${c.risk}</span></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;

        section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    } catch (err) {
        console.error('Comparison failed:', err);
    }
}

// ============ History ============
function addToHistory(distance, vehicleType, result) {
    const now = new Date();
    const time = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    predictionHistory.unshift({
        time,
        distance: distance + ' km',
        vehicle: vehicleType,
        fare: '₹' + result.predicted_fare.toFixed(2),
        risk: result.risk_category,
        confidence: result.confidence + '%'
    });

    if (predictionHistory.length > 10) predictionHistory.pop();
    renderHistory();
}

function renderHistory() {
    const card = document.getElementById('history-card');

    if (predictionHistory.length === 0) {
        card.innerHTML = '<p class="empty-state">No predictions made yet.</p>';
        return;
    }

    const riskClass = (risk) => 'risk-' + risk.toLowerCase();

    card.innerHTML = `
        <table class="history-table">
            <thead>
                <tr>
                    <th>Time</th>
                    <th>Distance</th>
                    <th>Vehicle</th>
                    <th>Predicted Fare</th>
                    <th>Risk</th>
                    <th>Confidence</th>
                </tr>
            </thead>
            <tbody>
                ${predictionHistory.map(h => `
                    <tr>
                        <td>${h.time}</td>
                        <td>${h.distance}</td>
                        <td>${h.vehicle}</td>
                        <td style="font-weight:600;">${h.fare}</td>
                        <td><span class="${riskClass(h.risk)}" style="font-weight:600;">${h.risk}</span></td>
                        <td>${h.confidence}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

// ============ Clear History ============
document.getElementById('btn-clear').addEventListener('click', () => {
    predictionHistory = [];
    renderHistory();
    document.getElementById('results-row').style.display = 'none';
    document.getElementById('btn-clear').style.display = 'none';
    document.getElementById('ride-distance').value = '';
    document.getElementById('comparison-section').style.display = 'none';
});

// ============ Theme Toggle ============
function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('uber-theme', theme);
    // Re-render charts with new theme colors
    if (dashboardData) {
        renderAllCharts(dashboardData);
    }
}

document.getElementById('theme-toggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    setTheme(current === 'dark' ? 'light' : 'dark');
});

// Load saved theme
(function () {
    const saved = localStorage.getItem('uber-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
})();

// ============ Init ============
document.addEventListener('DOMContentLoaded', loadDashboard);
