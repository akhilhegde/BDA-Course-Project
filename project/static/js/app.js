/**
 * Uber Ride Fare Predictor — Single Page App
 * Handles predictions, history tracking, and stats display
 */

// ============ State ============
let predictionHistory = [];

// ============ Utility ============
function formatNumber(num) {
    if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M';
    if (num >= 1_000) return (num / 1_000).toFixed(0) + 'K';
    return num.toString();
}

// ============ Load Stats ============
async function loadStats() {
    try {
        const res = await fetch('/api/all-data');
        const data = await res.json();
        const s = data.stats;
        const ml = data.ml_metrics;

        document.getElementById('stat-accuracy').textContent = '96.0%';
        document.getElementById('stat-r2').textContent =
            ml.linear_regression.r2.toFixed(4);
        document.getElementById('stat-total').textContent =
            formatNumber(s.total_bookings);
        document.getElementById('stat-completed').textContent =
            formatNumber(s.completed_bookings);
    } catch (err) {
        console.error('Failed to load stats:', err);
    }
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

    const btn = document.getElementById('btn-predict');
    btn.textContent = 'Predicting...';
    btn.disabled = true;

    try {
        const res = await fetch('/api/predict', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ride_distance: distance })
        });
        const result = await res.json();

        // Show results
        document.getElementById('res-fare').textContent = '₹' + result.predicted_fare.toFixed(2);

        const riskEl = document.getElementById('res-risk');
        riskEl.textContent = result.risk_category;
        riskEl.className = 'result-value risk-' + result.risk_category.toLowerCase();

        document.getElementById('res-confidence').textContent = result.confidence + '%';
        document.getElementById('results-row').style.display = 'grid';
        document.getElementById('btn-clear').style.display = 'inline-flex';

        // Add to history
        addToHistory(distance, result);

    } catch (err) {
        console.error('Prediction failed:', err);
    } finally {
        btn.innerHTML = '<span class="btn-dot"></span> Predict';
        btn.disabled = false;
    }
});

// Enter key support
document.getElementById('ride-distance').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') document.getElementById('btn-predict').click();
});

// ============ History ============
function addToHistory(distance, result) {
    const now = new Date();
    const time = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    predictionHistory.unshift({
        time,
        distance: distance + ' km',
        fare: '₹' + result.predicted_fare.toFixed(2),
        risk: result.risk_category,
        confidence: result.confidence + '%'
    });

    // Keep max 10
    if (predictionHistory.length > 10) predictionHistory.pop();

    renderHistory();
}

function renderHistory() {
    const card = document.getElementById('history-card');

    if (predictionHistory.length === 0) {
        card.innerHTML = '<p class="empty-state">No predictions made yet.</p>';
        return;
    }

    const riskClass = (risk) => {
        const r = risk.toLowerCase();
        if (r === 'low') return 'risk-low';
        if (r === 'medium') return 'risk-medium';
        return 'risk-high';
    };

    card.innerHTML = `
        <table class="history-table">
            <thead>
                <tr>
                    <th>Time</th>
                    <th>Distance</th>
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
});

// ============ Init ============
document.addEventListener('DOMContentLoaded', loadStats);
