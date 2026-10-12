# QRCODE_attendance

A modern, multi-tenant presence verification, identity assurance, and academic operations platform. Replaces traditional paper roll-calls and continuous Bluetooth beacons with **dynamic encrypted rotating QR codes**, **multi-factor biometric authentication** (Facial Recognition & WebAuthn Passkeys), and **digital canvas signatures**.

---

## 🏛️ Architecture Overview

The repository consists of three interconnected subsystems:

```
QRCODE_attendance/
├── attendanceBackend/        # Django REST Framework + Channels (WebSockets) Backend
│   └── attendance_system/    # Models, API endpoints, encryption, biometric processors
├── attendance_system/        # Next.js 16 Web Application for Students & Faculty
└── attendance_admin/         # Vite + React + Tailwind CSS Operations & Analytics Console
```

### 1. Backend (`attendanceBackend`)
* **REST & WebSockets**: Django 5.2, Django REST Framework, Django Channels (ASGI).
* **Cryptographic QR Rotation**: Fernet-encrypted dynamic tokens rotating every 60 seconds with 8-byte nonces.
* **Biometric Verification**:
  * 128-dimensional facial embedding vectors via `dlib`.
  * WebAuthn / FIDO2 Passkeys & fingerprint hardware authentication.
* **Security & Anti-Fraud**:
  * Single-device hardware binding (`primary_device_id`).
  * Haversine GPS proximity geofence (<50m).
  * Rate throttling via DRF `AdminRateThrottle`, `BiometricRateThrottle`, and `HandshakeRateThrottle`.
* **Reporting Engine**: ReportLab PDF generation for official attendance audit sheets with attendee signatures.

### 2. Client Application (`attendance_system`)
* **Framework**: Next.js 16, React 19, Tailwind CSS, Lucide Icons, shadcn UI.
* **Student Portal**: Dynamic QR scanner, face recognition webcam prompt, WebAuthn fingerprint verification, digital signature pad.
* **Faculty Console**: Session launcher, real-time dynamic QR code broadcaster, live headcount roster (Enrolled, Verified, Pending, Absent), 1-click signed PDF download.

### 3. Administrator Console (`attendance_admin`)
* **Framework**: React, Vite, TypeScript, Tailwind CSS.
* **Multi-Tenant Operations**: Isolated workspaces for academic campuses and enterprise organizations.
* **8 Core Operational Centers**:
  1. **Global Overview**: Real-time KPI cards, 7-day rolling trajectory line chart, biometric modality split doughnut, live check-in stream, and outcome distribution.
  2. **Manage Tenants**: Superuser exclusive provisioning form & active organizations directory.
  3. **Sessions / Shifts**: Session ID audits, venues, expected vs. verified cohort, dwell times, and PDF audits.
  4. **User Registry**: Student and faculty management, 1-click hardware device ID unbinding, and user provisioning.
  5. **Academic Structure**: Degree programs catalog, instructional units catalog, curriculum timeline matrix, batch cohort enrollment, and lecturer allocations.
  6. **Students At Risk**: Statutory <75% attendance threshold warnings, privacy-safe masked identifiers (`ST***01`), and directional trend arrows.
  7. **Security & Integrity**: Real-time audit stream of device collisions, unverified scan abandonments, and invalid token replays.
  8. **Ask The Data**: Conversational AI Telemetry Analyst interpreting natural language inquiries.

---

## 🚀 Getting Started

### Prerequisites
* Python 3.11+
* Node.js v20+ & npm

### 1. Backend Setup
```bash
cd attendanceBackend/attendance_system
pip install -r requirements.txt
python manage.py migrate
python seed_mock_data.py   # Seeds demo tenants, courses, sessions, and telemetry
python manage.py runserver 0.0.0.0:8000
```

### 2. Client Application Setup
```bash
cd attendance_system
npm install
npm run dev
# Running on http://localhost:3000
```

### 3. Admin Console Setup
```bash
cd attendance_admin
npm install
npm run dev -- --port 3001
# Running on http://localhost:3001
```

---

## 🔑 Demo Credentials

All test accounts share the password **`password123`**:

| Role | Username | Portal URL |
| :--- | :--- | :--- |
| **Platform Superuser** | `admin` | [http://localhost:3001](http://localhost:3001) |
| **Campus Tenant Admin** | `uon_admin` | [http://localhost:3001](http://localhost:3001) |
| **Enterprise Admin** | `acme_admin` | [http://localhost:3001](http://localhost:3001) |
| **Faculty Lecturer** | `prof_x` | [http://localhost:3000](http://localhost:3000) |
| **Student** | `logan` | [http://localhost:3000](http://localhost:3000) |
