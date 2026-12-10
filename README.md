# 🩺 Physio Monitor AI — Multi-Modal Rehabilitation & Telemetry Prototype

![Python](https://img.shields.io/badge/Python-3.10--3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![Streamlit](https://img.shields.io/badge/Streamlit-Clinical_UI-FF4B4B?style=for-the-badge&logo=streamlit&logoColor=white)
![ESP32](https://img.shields.io/badge/Hardware-ESP32_%2B_MAX30102-00979D?style=for-the-badge&logo=espressif&logoColor=white)
![Scikit-Learn](https://img.shields.io/badge/ML-Random_Forest-F7931E?style=for-the-badge&logo=scikitlearn&logoColor=white)
![MediaPipe](https://img.shields.io/badge/Vision-MediaPipe_%2B_OpenCV-00A8E8?style=for-the-badge&logo=opencv&logoColor=white)

**Physio Monitor AI** is a prototype that combines three signals in one Streamlit dashboard: live heart rate and SpO2 from an ESP32 with an optical PPG sensor, joint angles and repetition counts from MediaPipe pose estimation, and a facial-expression "pain index" from MediaPipe face landmarks. Each session is saved to SQLite and exported as a PDF report.

The dashboard gives a triage verdict from explicit clinical thresholds (Healthy / Borderline / named alert), and a Random Forest trained on a synthetic dataset runs as a secondary screen. The thresholds are what produce the verdict; the model is not allowed to name a disease on its own. Read [What is measured and what is entered](#-what-is-measured-and-what-is-entered) before anything else in this README.

This is the v2 build of the project.

---

## 🔍 What is measured and what is entered

| Signal | Source | Honest description |
| :--- | :--- | :--- |
| Heart rate | ESP32 + MAX30102 / MAX30100 | Measured. Filtered at 100 Hz with a Schmitt-trigger beat detector and a 5-beat median interval. |
| SpO2 | same sensor | Measured, with the Maxim empirical AC/DC ratio curve. The firmware clamps output to 92.0–99.6 %, so the dashboard's hypoxia path cannot be reached from real hardware. |
| Body temperature | Sidebar slider (operator) | **Not measured.** The firmware prints a fixed `36.8` placeholder as the third field; no temperature sensor is fitted. |
| Blood pressure | Sidebar sliders (operator) | **Not measured.** No BP sensor or cuff is part of this build. |
| Fall status | Sidebar dropdown (operator) | **Not measured.** There is no accelerometer. |
| ECG trace | Generated in `app.py` | **Simulated.** A Gaussian PQRST template paced by the measured heart rate. It is a visual, not an ECG recording. |
| Joint angle, rep count, shoulder tilt, pain index | MediaPipe Pose + Face on webcam, photo or upload | Computed from the image. The pain index is a normalized brow/eye/mouth distance heuristic, not a validated pain scale. |

Every claim above is checkable in the code. The firmware contains no temperature register reads.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Hardware ["1. Embedded IoT Layer (ESP32)"]
        S[GY-MAX3010X Sensor] -->|I2C D21/D22 @ 100kHz| MCU[ESP32 DevKit V1]
        MCU -->|DSP: DC tracking + low-pass + Schmitt trigger + Maxim SpO2| SER[USB Serial @ 115200 baud]
    end

    subgraph Vision ["2. Biomechanical Vision Layer"]
        CAM[Webcam / Snapshot / Upload] --> MP1[MediaPipe Pose: 33 Landmarks]
        CAM --> MP2[MediaPipe Face: 478 Landmarks]
        MP1 --> FSM[Joint Angle & Rep FSM]
        MP2 --> PAIN[Normalized Facial Pain Index]
    end

    subgraph Core ["3. Dashboard & Triage (Streamlit)"]
        SER --> HS[hardware_stream.py]
        HS --> TR[Threshold triage + RF screen]
        FSM & PAIN --> VE[vision_engine.py]
        TR & VE --> UI[app.py: 5-tab platform]
    end

    subgraph Storage ["4. Persistence & Reporting"]
        UI --> DB[(SQLite: physio_sessions.db)]
        DB --> PDF[session_manager.py: FPDF2 report]
    end
```

---

## ✨ What is in it

### 1. Embedded PPG processing (`firmware/esp32_max30102.ino`)
* Auto-detects a MAX30102 (part ID `0x15`) or a MAX30100 (part ID `0x11`) and tries both I2C pin orders with bus recovery.
* 100 Hz pipeline: DC baseline tracking, a two-stage low-pass filter (~4.5 Hz), and a Schmitt-trigger beat detector with a 5-beat median interval to reject dicrotic-notch double counts.
* SpO2 from Maxim's empirical quadratic AC/DC ratio curve, reported every 400 ms as `bpm,spo2,temp`.
* Resets telemetry to zero when the finger is lifted.

### 2. Triage (`app.py`)
* Explicit thresholds decide the verdict: Hypoxia (SpO2 < 92), Hypertension (≥ 140/90), Fever (≥ 38.0 °C), Tachycardia (> 110 bpm), Bradycardia (< 50 bpm), Critical Fall Alert, otherwise **Healthy**, or **Borderline readings** when a value sits outside the resting range but below the alert threshold.
* The verdict carries no percentage. A rule-based threshold does not produce a confidence score, so the dashboard shows "Vitals in range", "Not enough evidence for a diagnosis" or "Rule-based threshold" instead of a number.
* The Random Forest is a screen, not the verdict. It can force "Borderline readings" when every vital is in range but the model disagrees strongly. Its probability for its own top class is stored with the session for analysis; it is never displayed as a confidence in the verdict.
* Built-in physiological simulator so the dashboard works without hardware.

### 3. Vision and rehab (`vision_engine.py`)
* Three input modes: webcam burst, single camera photo, uploaded image.
* Six exercises (elbow flexion, shoulder abduction, shoulder forward flexion, knee extension, squat / sit-to-stand, posture check) tracked left or right with `atan2` angles and a two-state repetition counter.
* Facial pain index from normalized brow furrow, eyelid opening and mouth stretch, fused with heart rate for a distress warning.

### 4. Sessions and reports (`session_manager.py`)
* SQLite table of every saved session, and a one-click FPDF2 clinical report with a triage banner, a vitals table with reference ranges, and the rehab summary.

---

## 📁 Repository Structure

```text
Physio_Monitor_AI_v2/
├── README.md
├── .gitignore
├── docs/
│   └── confusion_matrix.png
└── Physio_Monitor_Pro/
    ├── app.py                                          # Streamlit UI, threshold triage, simulated ECG
    ├── hardware_stream.py                              # Serial port manager and telemetry parser
    ├── vision_engine.py                                # MediaPipe pose/face angles, reps, pain index
    ├── session_manager.py                              # SQLite persistence and FPDF2 report
    ├── train.py                                        # Trains and saves the three model artifacts
    ├── requirements.txt
    ├── firmware/
    │   └── esp32_max30102.ino                          # ESP32 + MAX30102/MAX30100 firmware
    ├── models/
    │   ├── physio_monitor_rf_optimized.pkl
    │   ├── feature_scaler.pkl
    │   ├── le_target.pkl
    │   ├── pose_landmarker_lite.task
    │   └── face_landmarker.task
    └── data/
        └── Synthetic_patient-HealthCare-Monitoring_dataset.csv
```

---

## 🚀 Quick Start

### 1. Clone and install
```bash
git clone https://github.com/Moh22me/Physio_Monitor_AI_v2.git
cd Physio_Monitor_AI_v2/Physio_Monitor_Pro
pip install -r requirements.txt
```
`requirements.txt` is pinned to the versions the project was built and tested with, on Python 3.10 to 3.12.

### 2. Run the dashboard
```bash
streamlit run app.py
```
No hardware? Pick **🟢 Live Physiological Simulator** in the sidebar and the dashboard runs on generated vitals. The **AI Vision & Rehab** tab works from an uploaded photo with no camera.

### 3. Optional: flash the ESP32
1. In Arduino IDE, install the **MAX30100_PulseOximeter** library from Library Manager (needed for the MAX30100 fallback path).
2. Open `firmware/esp32_max30102.ino`.
3. Select **DOIT ESP32 DEVKIT V1**, set your COM port, upload, and close the Serial Monitor before connecting from the dashboard.
4. Wire VIN → VIN or 3V3, GND → GND, SDA → D21, SCL → D22. The firmware also tries the swapped order.
5. In the sidebar choose **🔌 Arduino Nano (USB Serial)**, pick the port, 115200 baud, and press Connect.

### 4. Retrain the model (optional)
```bash
python train.py
```
Writes `models/physio_monitor_rf_optimized.pkl`, `feature_scaler.pkl` and `le_target.pkl`, then prints the file sizes so a truncated write is obvious. The shipped artifacts were produced by this script with `random_state=42` and an 80/20 split, under scikit-learn 1.7.2, which is the version pinned in `requirements.txt`. The `.pkl` files are pickles: loading them under a different scikit-learn version raises `InconsistentVersionWarning` and may change predictions, so retrain if you change the version.

---

## 📊 Results

Random Forest, 60,000-row synthetic dataset, 80/20 hold-out split, `random_state=42`, scikit-learn 1.7.2:

**Overall accuracy: 95.77 %** (11,492 of 12,000 correct)

![Confusion matrix](docs/confusion_matrix.png)

| Class | Precision | Recall | F1 | Support |
| :--- | ---: | ---: | ---: | ---: |
| Asthma | 0.925 | 0.932 | 0.928 | 2,316 |
| Diabetes Mellitus | 0.953 | 0.899 | 0.926 | 2,426 |
| Healthy | 1.000 | 1.000 | 1.000 | 2,433 |
| Heart Disease | 0.935 | 0.996 | 0.964 | 2,446 |
| Hypertension | 0.976 | 0.960 | 0.968 | 2,379 |
| **Macro average** | **0.958** | **0.957** | **0.957** | 12,000 |

Feature importances: heart rate 0.193, diastolic BP 0.175, systolic BP 0.168, SpO2 0.134, temperature 0.118, the four derived alert flags 0.036–0.067, data accuracy 0.002, fall flag 0.000.

Read those numbers with two caveats:

* **The dataset is synthetic.** Each class was generated with its own vitals profile (for example Asthma averages 89 % SpO2, Hypertension averages 172/112 mmHg, Heart Disease averages 119.6 bpm at 159/100 mmHg), so the classes are close to linearly separable. Real clinical data is much harder and this accuracy will not transfer.
* **The forest mostly relearns the threshold table.** The four alert-flag columns in the dataset are exact functions of the vitals, so the model has little to discover. That is why the dashboard verdict comes from explicit thresholds and the model is only a screen. To make the ML carry the project, it needs a dataset with overlapping classes and an ablation against the thresholds.

---

## ⚠️ Limitations and ethics
* Academic prototype. **Not a medical device**, not validated against reference instruments, and not a substitute for clinical judgement.
* No measurement of accuracy against a pulse oximeter, a cuff or a manual rep count yet. That is the honest gap in this project.
* Sessions are stored unencrypted in a local SQLite file (`physio_sessions.db`) and are not anonymised. Do not put real patient data in it. The file is gitignored.
* The pain index is a geometric heuristic on face landmarks, not a pain scale.
* The ECG plot is generated, not recorded.

---

## 👨‍💻 Author
**Mohamed Ayman** — AI Engineer | Embedded Biomedical Systems
