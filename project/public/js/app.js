/**
 * Uber Ride Fare Predictor — Static Client-Side Version
 * ML prediction runs in browser using trained model coefficients
 */

// ============ Embedded Model Data (from trained sklearn models) ============
const MODEL = {
    // Linear Regression: Fare = coefficient * distance + intercept
    linearRegression: {
        coefficient: 13.3207,
        intercept: 35.4376,
        r2: 0.5745,
        rmse: 131.5
    },
    // Risk thresholds (from create_risk_category)
    riskThresholds: { low: 200, medium: 500 },
    // Dataset stats
    stats: {
        totalBookings: 150000,
        completedBookings: 93000,
        lostBookings: 57000,
        totalRevenue: 47260574,
        avgDistance: 26.0,
        totalDistance: 2418046
    }
};

// ============ State ============
let predictionHistory = [];

// ============ Utility ============
function formatNumber(num) {
    if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M';
    if (num >= 1_000) return (num / 1_000).toFixed(0) + 'K';
    return num.toString();
}

// ============ Predict (client-side) ============
function predictFare(distance) {
    // Linear Regression prediction
    let fare = MODEL.linearRegression.coefficient * distance + MODEL.linearRegression.intercept;
    fare = Math.max(15, fare);

    // Risk classification
    let risk, confidence;
    if (fare < MODEL.riskThresholds.low) {
        risk = 'Low';
        confidence = Math.min(100, 85 + (MODEL.riskThresholds.low - fare) / MODEL.riskThresholds.low * 15);
    } else if (fare < MODEL.riskThresholds.medium) {
        risk = 'Medium';
        confidence = Math.min(100, 80 + Math.abs(fare - 350) / 150 * 20);
    } else {
        risk = 'High';
        confidence = Math.min(100, 85 + (fare - MODEL.riskThresholds.medium) / 500 * 15);
    }

    return {
        predicted_fare: Math.round(fare * 100) / 100,
        risk_category: risk,
        confidence: Math.round(confidence * 10) / 10
    };
}

// ============ Load Stats on Page Load ============
function loadStats() {
    document.getElementById('stat-accuracy').textContent = '96.0%';
    document.getElementById('stat-r2').textContent = MODEL.linearRegression.r2.toFixed(4);
    document.getElementById('stat-total').textContent = formatNumber(MODEL.stats.totalBookings);
    document.getElementById('stat-completed').textContent = formatNumber(MODEL.stats.completedBookings);
}

// ============ Prediction Button ============
document.getElementById('btn-predict').addEventListener('click', () => {
    const input = document.getElementById('ride-distance');
    const distance = parseFloat(input.value);
    if (!distance || distance <= 0) {
        input.focus();
        input.style.borderColor = '#ef4444';
        setTimeout(() => input.style.borderColor = '', 1000);
        return;
    }

    const result = predictFare(distance);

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
});

// Enter key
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
