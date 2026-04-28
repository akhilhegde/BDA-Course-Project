"""
Flask Web App for Uber Ride Analytics Dashboard
Assignment 7 - BDA Course Project
"""
from flask import Flask, render_template, jsonify, request
import pandas as pd
import numpy as np
import joblib
import json
import os

app = Flask(__name__)

DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
MODELS_DIR = os.path.join(DATA_DIR, 'models')

# Load pre-computed data and models
dashboard_data = None
ml_metrics = None
lr_model = None
rf_model = None
label_encoder = None


def load_resources():
    global dashboard_data, ml_metrics, lr_model, rf_model, label_encoder

    with open(os.path.join(DATA_DIR, 'dashboard_data.json'), 'r') as f:
        dashboard_data = json.load(f)

    with open(os.path.join(DATA_DIR, 'ml_metrics.json'), 'r') as f:
        ml_metrics = json.load(f)

    lr_model = joblib.load(os.path.join(MODELS_DIR, 'linear_regression.pkl'))
    rf_model = joblib.load(os.path.join(MODELS_DIR, 'risk_classifier.pkl'))
    label_encoder = joblib.load(os.path.join(MODELS_DIR, 'label_encoder.pkl'))


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/stats')
def get_stats():
    return jsonify(dashboard_data['stats'])


@app.route('/api/charts/<chart_type>')
def get_chart_data(chart_type):
    valid_charts = [
        'monthly_bookings', 'quarterly_bookings', 'vehicle_revenue',
        'monthly_revenue', 'top_pickups', 'top_drops',
        'payment_distribution', 'status_distribution',
        'customer_cancel_reasons', 'driver_cancel_reasons',
        'risk_distribution', 'distance_histogram', 'value_histogram'
    ]
    if chart_type in valid_charts:
        return jsonify(dashboard_data[chart_type])
    return jsonify({'error': 'Invalid chart type'}), 400


@app.route('/api/ml-metrics')
def get_ml_metrics():
    return jsonify(ml_metrics)


VEHICLE_PRICING = {
    'Auto':          {'base': 25, 'per_km': 12},
    'Bike':          {'base': 15, 'per_km': 7},
    'eBike':         {'base': 20, 'per_km': 8},
    'Go Mini':       {'base': 35, 'per_km': 14},
    'Go Sedan':      {'base': 45, 'per_km': 16},
    'Premier Sedan': {'base': 60, 'per_km': 20},
    'Uber XL':       {'base': 80, 'per_km': 22},
}


def get_vehicle_fare(distance, vehicle_type):
    """Calculate fare for a specific vehicle type"""
    p = VEHICLE_PRICING.get(vehicle_type, {'base': 30, 'per_km': 13})
    return round(p['base'] + p['per_km'] * distance, 2)


@app.route('/api/predict', methods=['POST'])
def predict():
    data = request.get_json()
    ride_distance = float(data.get('ride_distance', 0))
    vehicle_type = data.get('vehicle_type', None)

    if vehicle_type and vehicle_type in VEHICLE_PRICING:
        predicted_value = get_vehicle_fare(ride_distance, vehicle_type)
    else:
        predicted_value = lr_model.predict([[ride_distance]])[0]
        predicted_value = max(15, round(predicted_value, 2))

    # Random Forest: predict risk category
    risk_encoded = rf_model.predict([[ride_distance, predicted_value]])[0]
    risk_label = label_encoder.inverse_transform([risk_encoded])[0]

    # Risk confidence
    risk_proba = rf_model.predict_proba([[ride_distance, predicted_value]])[0]
    confidence = round(float(max(risk_proba)) * 100, 1)

    return jsonify({
        'predicted_fare': round(predicted_value, 2),
        'risk_category': risk_label,
        'confidence': confidence,
        'vehicle_type': vehicle_type or 'Average',
        'model_info': {
            'fare_model': 'Linear Regression',
            'risk_model': 'Random Forest Classifier',
            'r2_score': ml_metrics['linear_regression']['r2'],
            'accuracy': ml_metrics['risk_classifier']['accuracy']
        }
    })


@app.route('/api/compare', methods=['POST'])
def compare_fares():
    data = request.get_json()
    ride_distance = float(data.get('ride_distance', 0))
    results = []
    for vtype, pricing in VEHICLE_PRICING.items():
        fare = get_vehicle_fare(ride_distance, vtype)
        risk_encoded = rf_model.predict([[ride_distance, fare]])[0]
        risk_label = label_encoder.inverse_transform([risk_encoded])[0]
        results.append({
            'vehicle_type': vtype,
            'fare': fare,
            'risk': risk_label,
            'base': pricing['base'],
            'per_km': pricing['per_km']
        })
    results.sort(key=lambda x: x['fare'])
    return jsonify({'distance': ride_distance, 'comparisons': results})


@app.route('/api/all-data')
def get_all_data():
    """Single endpoint to get everything at once"""
    return jsonify({
        'stats': dashboard_data['stats'],
        'charts': {
            'monthly_bookings': dashboard_data['monthly_bookings'],
            'quarterly_bookings': dashboard_data['quarterly_bookings'],
            'vehicle_revenue': dashboard_data['vehicle_revenue'],
            'monthly_revenue': dashboard_data['monthly_revenue'],
            'top_pickups': dashboard_data['top_pickups'],
            'top_drops': dashboard_data['top_drops'],
            'payment_distribution': dashboard_data['payment_distribution'],
            'status_distribution': dashboard_data['status_distribution'],
            'customer_cancel_reasons': dashboard_data['customer_cancel_reasons'],
            'driver_cancel_reasons': dashboard_data['driver_cancel_reasons'],
            'risk_distribution': dashboard_data['risk_distribution'],
            'distance_histogram': dashboard_data['distance_histogram'],
            'value_histogram': dashboard_data['value_histogram'],
        },
        'ml_metrics': ml_metrics
    })


if __name__ == '__main__':
    load_resources()
    print("🚀 Uber Ride Analytics Dashboard running at http://localhost:5000")
    app.run(debug=True, port=5000)
