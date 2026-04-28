"""
ML Pipeline for Uber Ride Analytics
Handles data preprocessing (Assignment 4) and model training (Assignment 5)
"""
import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import mean_squared_error, accuracy_score, classification_report
from sklearn.preprocessing import LabelEncoder
import joblib
import os
import json

DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
MODELS_DIR = os.path.join(DATA_DIR, 'models')


def load_and_clean_data(filepath):
    """Assignment 4: Load data and handle missing values"""
    print("[1/5] Loading dataset...")
    df = pd.read_excel(filepath)
    print(f"  Loaded {len(df)} rows, {len(df.columns)} columns")

    # Clean column names
    df.columns = df.columns.str.strip()

    print("[2/5] Handling missing values (Assignment 4 approach)...")
    # Numerical: mean/median imputation
    df['Booking Value'] = df['Booking Value'].fillna(df['Booking Value'].mean())
    df['Ride Distance'] = df['Ride Distance'].fillna(df['Ride Distance'].median())
    df['Driver Ratings'] = df['Driver Ratings'].fillna(df['Driver Ratings'].mean())
    df['Customer Rating'] = df['Customer Rating'].fillna(df['Customer Rating'].mean())

    # Categorical: mode (max count) imputation
    df['Vehicle Type'] = df['Vehicle Type'].fillna(df['Vehicle Type'].mode()[0])
    df['Payment Method'] = df['Payment Method'].fillna(df['Payment Method'].mode()[0])
    df['Booking Status'] = df['Booking Status'].fillna(df['Booking Status'].mode()[0])

    # Fill cancellation/incomplete reasons
    df['Reason for cancelling by Customer'] = df['Reason for cancelling by Customer'].fillna('N/A')
    df['Driver Cancellation Reason'] = df['Driver Cancellation Reason'].fillna('N/A')
    df['Incomplete Rides Reason'] = df['Incomplete Rides Reason'].fillna('N/A')
    df['Cancelled Rides by Customer'] = df['Cancelled Rides by Customer'].fillna(0)
    df['Cancelled Rides by Driver'] = df['Cancelled Rides by Driver'].fillna(0)
    df['Incomplete Rides'] = df['Incomplete Rides'].fillna(0)

    # Remove duplicates
    df.drop_duplicates(inplace=True)
    print(f"  After cleaning: {len(df)} rows, {df.isnull().sum().sum()} missing values")
    return df


def create_realistic_fare(df):
    """
    Feature engineering: create realistic fare based on actual Indian Uber pricing.
    Real Uber India pricing tiers (approx):
      - Auto:        Base ₹25, ₹12/km
      - Bike:        Base ₹15, ₹7/km
      - eBike:       Base ₹20, ₹8/km
      - Go Mini:     Base ₹35, ₹14/km
      - Go Sedan:    Base ₹45, ₹16/km
      - Premier Sedan: Base ₹60, ₹20/km
      - Uber XL:     Base ₹80, ₹22/km
    Plus a small random noise to simulate surge, time-of-day, route variation.
    """
    pricing = {
        'Auto':           {'base': 25, 'per_km': 12},
        'Bike':           {'base': 15, 'per_km': 7},
        'eBike':          {'base': 20, 'per_km': 8},
        'Go Mini':        {'base': 35, 'per_km': 14},
        'Go Sedan':       {'base': 45, 'per_km': 16},
        'Premier Sedan':  {'base': 60, 'per_km': 20},
        'Uber XL':        {'base': 80, 'per_km': 22},
    }

    np.random.seed(42)

    def calc_fare(row):
        vtype = row['Vehicle Type']
        dist = row['Ride Distance']
        if pd.isna(dist) or dist <= 0:
            dist = 5.0  # default
        p = pricing.get(vtype, {'base': 30, 'per_km': 13})
        fare = p['base'] + p['per_km'] * dist
        # Add ±15% random noise for surge/time/route variation
        noise = np.random.uniform(0.85, 1.15)
        return round(fare * noise, 2)

    df['Realistic Fare'] = df.apply(calc_fare, axis=1)
    return df


def create_risk_category(df):
    """Assignment 5: Feature engineering — risk categories based on realistic fares"""
    def risk_category(value):
        if pd.isna(value):
            return "Low"
        if value < 200:
            return "Low"
        elif value < 500:
            return "Medium"
        else:
            return "High"

    df['Risk Category'] = df['Realistic Fare'].apply(risk_category)
    df['Distance_to_Value'] = np.where(
        df['Ride Distance'] > 0,
        df['Realistic Fare'] / df['Ride Distance'],
        0
    )
    return df


def train_linear_regression(df):
    """Assignment 5: Linear Regression — Predict Realistic Fare from Ride Distance"""
    print("[3/5] Training Linear Regression (Ride Distance → Fare)...")
    clean = df.dropna(subset=['Ride Distance', 'Realistic Fare'])
    X = clean[['Ride Distance']]
    y = clean['Realistic Fare']

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    model = LinearRegression()
    model.fit(X_train, y_train)
    y_pred = model.predict(X_test)

    mse = mean_squared_error(y_test, y_pred)
    rmse = np.sqrt(mse)
    r2 = model.score(X_test, y_test)

    print(f"  MSE: {mse:.2f}, RMSE: {rmse:.2f}, R²: {r2:.4f}")
    print(f"  Coefficient: {model.coef_[0]:.4f}, Intercept: {model.intercept_:.4f}")

    metrics = {
        'mse': round(mse, 2),
        'rmse': round(rmse, 2),
        'r2': round(r2, 4),
        'coefficient': round(model.coef_[0], 4),
        'intercept': round(model.intercept_, 4)
    }

    joblib.dump(model, os.path.join(MODELS_DIR, 'linear_regression.pkl'))
    return model, metrics


def train_risk_classifier(df):
    """Assignment 5: Random Forest — Classify Risk Category"""
    print("[4/5] Training Random Forest Classifier (Risk Category)...")
    le = LabelEncoder()
    df['Risk Category Encoded'] = le.fit_transform(df['Risk Category'])

    clean = df.dropna(subset=['Ride Distance', 'Realistic Fare'])
    X = clean[['Ride Distance', 'Realistic Fare']]
    y = clean['Risk Category Encoded']

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    rf = RandomForestClassifier(n_estimators=100, random_state=42)
    rf.fit(X_train, y_train)
    y_pred = rf.predict(X_test)

    accuracy = accuracy_score(y_test, y_pred)
    cv_scores = cross_val_score(rf, X, y, cv=5)

    print(f"  Accuracy: {accuracy:.4f}")
    print(f"  CV Mean: {cv_scores.mean():.4f}")

    metrics = {
        'accuracy': round(accuracy, 4),
        'cv_mean': round(cv_scores.mean(), 4),
        'cv_std': round(cv_scores.std(), 4),
        'classes': list(le.classes_)
    }

    joblib.dump(rf, os.path.join(MODELS_DIR, 'risk_classifier.pkl'))
    joblib.dump(le, os.path.join(MODELS_DIR, 'label_encoder.pkl'))
    return rf, le, metrics


def generate_dashboard_data(df):
    """Generate aggregated JSON data for the frontend dashboard"""
    print("[5/5] Generating dashboard data...")

    # Parse date
    df['Date'] = pd.to_datetime(df['Date'])
    df['Month'] = df['Date'].dt.month
    df['MonthName'] = df['Date'].dt.strftime('%b')
    df['Quarter'] = df['Date'].dt.quarter

    completed = df[df['Booking Status'] == 'Completed']

    # KPI Stats
    stats = {
        'total_bookings': int(len(df)),
        'completed_bookings': int(len(completed)),
        'cancelled_by_customer': int(len(df[df['Booking Status'] == 'Cancelled by Customer'])),
        'cancelled_by_driver': int(len(df[df['Booking Status'] == 'Cancelled by Driver'])),
        'incomplete_rides': int(len(df[df['Booking Status'].str.contains('Incomplete', na=False)])),
        'total_revenue': round(float(completed['Booking Value'].sum()), 0),
        'avg_distance': round(float(completed['Ride Distance'].mean()), 2),
        'total_distance': round(float(completed['Ride Distance'].sum()), 0),
        'avg_customer_rating': round(float(completed['Customer Rating'].mean()), 2),
        'avg_driver_rating': round(float(completed['Driver Ratings'].mean()), 2),
        'lost_bookings': int(len(df[df['Booking Status'] != 'Completed'])),
    }

    # Monthly bookings (completed)
    monthly_bookings = completed.groupby('Month').size().reindex(range(1, 13), fill_value=0)
    monthly_data = {
        'labels': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        'values': [int(v) for v in monthly_bookings.values]
    }

    # Quarterly bookings
    quarterly_bookings = completed.groupby('Quarter').size()
    quarterly_data = {
        'labels': ['Q1', 'Q2', 'Q3', 'Q4'],
        'values': [int(quarterly_bookings.get(q, 0)) for q in range(1, 5)]
    }

    # Revenue by vehicle type
    revenue_by_vehicle = completed.groupby('Vehicle Type')['Booking Value'].sum().sort_values(ascending=False)
    vehicle_revenue = {
        'labels': list(revenue_by_vehicle.index),
        'values': [round(float(v), 0) for v in revenue_by_vehicle.values]
    }

    # Monthly revenue
    monthly_revenue = completed.groupby('Month')['Booking Value'].sum().reindex(range(1, 13), fill_value=0)
    monthly_rev_data = {
        'labels': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        'values': [round(float(v), 0) for v in monthly_revenue.values]
    }

    # Top pickup locations
    top_pickups = df['Pickup Location'].value_counts().head(10)
    pickup_data = {
        'labels': list(top_pickups.index),
        'values': [int(v) for v in top_pickups.values]
    }

    # Top drop locations
    top_drops = df['Drop Location'].value_counts().head(10)
    drop_data = {
        'labels': list(top_drops.index),
        'values': [int(v) for v in top_drops.values]
    }

    # Payment method distribution
    payment_dist = completed['Payment Method'].value_counts()
    payment_data = {
        'labels': list(payment_dist.index),
        'values': [int(v) for v in payment_dist.values]
    }

    # Booking status distribution
    status_dist = df['Booking Status'].value_counts()
    status_data = {
        'labels': list(status_dist.index),
        'values': [int(v) for v in status_dist.values]
    }

    # Cancellation reasons
    cust_cancel = df[df['Reason for cancelling by Customer'] != 'N/A']['Reason for cancelling by Customer'].value_counts()
    cust_cancel_data = {
        'labels': list(cust_cancel.index),
        'values': [int(v) for v in cust_cancel.values]
    }

    driver_cancel = df[df['Driver Cancellation Reason'] != 'N/A']['Driver Cancellation Reason'].value_counts()
    driver_cancel_data = {
        'labels': list(driver_cancel.index),
        'values': [int(v) for v in driver_cancel.values]
    }

    # Risk category distribution
    risk_dist = df['Risk Category'].value_counts()
    risk_data = {
        'labels': list(risk_dist.index),
        'values': [int(v) for v in risk_dist.values]
    }

    # Ride distance distribution (histogram data)
    hist_values, hist_edges = np.histogram(completed['Ride Distance'].dropna(), bins=20)
    distance_hist = {
        'labels': [f"{hist_edges[i]:.0f}-{hist_edges[i+1]:.0f}" for i in range(len(hist_values))],
        'values': [int(v) for v in hist_values]
    }

    # Booking value distribution
    val_hist, val_edges = np.histogram(completed['Booking Value'].dropna(), bins=20)
    value_hist = {
        'labels': [f"₹{val_edges[i]:.0f}-{val_edges[i+1]:.0f}" for i in range(len(val_hist))],
        'values': [int(v) for v in val_hist]
    }

    dashboard_data = {
        'stats': stats,
        'monthly_bookings': monthly_data,
        'quarterly_bookings': quarterly_data,
        'vehicle_revenue': vehicle_revenue,
        'monthly_revenue': monthly_rev_data,
        'top_pickups': pickup_data,
        'top_drops': drop_data,
        'payment_distribution': payment_data,
        'status_distribution': status_data,
        'customer_cancel_reasons': cust_cancel_data,
        'driver_cancel_reasons': driver_cancel_data,
        'risk_distribution': risk_data,
        'distance_histogram': distance_hist,
        'value_histogram': value_hist,
    }

    return dashboard_data


def run_pipeline(xlsx_path):
    """Full pipeline: load → clean → feature engineer → train → export"""
    os.makedirs(MODELS_DIR, exist_ok=True)

    # Step 1–2: Load and clean
    df = load_and_clean_data(xlsx_path)

    # Feature engineering — realistic fares based on Indian Uber pricing
    df = create_realistic_fare(df)
    df = create_risk_category(df)

    # Step 3: Train Linear Regression
    lr_model, lr_metrics = train_linear_regression(df)

    # Step 4: Train Risk Classifier
    rf_model, le, rf_metrics = train_risk_classifier(df)

    # Step 5: Generate dashboard data
    dashboard_data = generate_dashboard_data(df)

    # Save all data
    ml_metrics = {
        'linear_regression': lr_metrics,
        'risk_classifier': rf_metrics
    }

    with open(os.path.join(DATA_DIR, 'dashboard_data.json'), 'w') as f:
        json.dump(dashboard_data, f, indent=2)

    with open(os.path.join(DATA_DIR, 'ml_metrics.json'), 'w') as f:
        json.dump(ml_metrics, f, indent=2)

    print("\n✅ Pipeline complete!")
    print(f"  Dashboard data: {DATA_DIR}/dashboard_data.json")
    print(f"  ML metrics: {DATA_DIR}/ml_metrics.json")
    print(f"  Models: {MODELS_DIR}/")

    return dashboard_data, ml_metrics


if __name__ == '__main__':
    xlsx_path = os.path.join(os.path.dirname(__file__), '..', 'uber.xlsx')
    run_pipeline(xlsx_path)
