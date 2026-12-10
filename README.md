# 🩺 Physio Monitor AI — Multi-Modal Rehabilitation & Telemetry Prototype

![Python](https://img.shields.io/badge/Python-3.10--3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![Streamlit](https://img.shields.io/badge/Streamlit-Clinical_UI-FF4B4B?style=for-the-badge&logo=streamlit&logoColor=white)
![ESP32](https://img.shields.io/badge/Hardware-ESP32_%2B_MAX30102-00979D?style=for-the-badge&logo=espressif&logoColor=white)
![Scikit-Learn](https://img.shields.io/badge/ML-Screening_%2B_Anomaly-F7931E?style=for-the-badge&logo=scikitlearn&logoColor=white)
![MediaPipe](https://img.shields.io/badge/Vision-MediaPipe_%2B_OpenCV-00A8E8?style=for-the-badge&logo=opencv&logoColor=white)

**Physio Monitor AI** is a prototype that combines three signals in one Streamlit dashboard: live heart rate and SpO2 from an ESP32 with an optical PPG sensor, joint angles and repetition counts from MediaPipe pose estimation, and a facial-expression "pain index" from MediaPipe face landmarks. Each session is saved to SQLite and exported as a PDF report.

The dashboard's verdict comes from explicit clinical thresholds (Healthy / Borderline / named alert). Beside the verdict sits an **AI second opinion**: a screening model that estimates the probability that one of those threshold alerts is present, and an anomaly score that says how far a reading sits from a reference range. Both are fitted on real charted ICU vitals, and neither one names a disease. Read [What is measured and what is entered](#-what-is-measured-and-what-is-entered) before anything else in this README.

This is the v3 build. The v2 build shipped a five-class disease classifier; [the AI layer](#-the-ai-layer-what-shipped-what-failed-what-replaced-it) explains why it was retired and what replaced it.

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
        HS --> TR[Threshold triage + AI second opinion]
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
* Explicit thresholds decide the verdict: Hypoxia (SpO2 < 92), Hypertension (≥ 140/90), Fever (≥ 38.0 °C), Tachycardia (> 110 bpm), Bradycardia (< 50 bpm), Critical Fall Alert, otherwise **Healthy**, or **Borderline readings** when a value sits outside the resting range but below the alert threshold. The thresholds are unchanged from v2.
* The verdict carries no percentage. A rule-based threshold does not produce a confidence score, so the dashboard shows "Vitals in range", "Not enough evidence for a diagnosis" or "Rule-based threshold" instead of a number.
* Under the verdict card there is an **AI second opinion** strip: P(alert) with every vital that was entered, P(alert) with the hand-entered blood pressure and temperature ignored, and the anomaly score with the vital that drove it.
* When an alert rests entirely on a typed-in blood pressure or temperature, the strip says so in as many words: the device alone would not raise it. That replaces the silent 120/80/36.8 defaults the older code used.
* The five-class disease forest and the code that could force a borderline verdict from a disease prediction are gone. Nothing in the dashboard names a disease.
* Built-in physiological simulator so the dashboard works without hardware.

### 3. Vision and rehab (`vision_engine.py`)
* Three input modes: webcam burst, single camera photo, uploaded image.
* Six exercises (elbow flexion, shoulder abduction, shoulder forward flexion, knee extension, squat / sit-to-stand, posture check) tracked left or right with `atan2` angles and a two-state repetition counter.
* Facial pain index from normalized brow furrow, eyelid opening and mouth stretch, fused with heart rate for a distress warning.

### 4. Sessions and reports (`session_manager.py`)
* SQLite table of every saved session, and a one-click FPDF2 clinical report with a triage banner, a vitals table with reference ranges, and the rehab summary.
* Saved sessions store P(alert) in the existing `confidence` column, and the PDF labels that part of the report "Clinical triage assessment (rule-based thresholds)".

---

## 📁 Repository Structure

```text
Physio_Monitor_AI_v2/
├── README.md
├── .gitignore
├── docs/
│   ├── confusion_matrix.png                            # retired five-class model, kept for the record
│   └── figures/                                        # cross-dataset evaluation figures
└── Physio_Monitor_Pro/
    ├── app.py                                          # Streamlit UI, threshold triage, AI second opinion, simulated ECG
    ├── hardware_stream.py                              # Serial port manager and telemetry parser
    ├── vision_engine.py                                # MediaPipe pose/face angles, reps, pain index
    ├── session_manager.py                              # SQLite persistence and FPDF2 report
    ├── train_v3.py                                     # Rebuilds the screening model and the anomaly reference
    ├── train.py                                        # The retired five-class trainer, kept for the record
    ├── requirements.txt
    ├── firmware/
    │   └── esp32_max30102.ino                          # ESP32 + MAX30102/MAX30100 firmware
    ├── models/
    │   ├── screening_model.pkl                         # P(threshold alert), fitted on real ICU vitals
    │   ├── anomaly_reference.json                      # Per-vital robust reference ranges
    │   ├── model_card.json                             # Version, target, metrics, anomaly fit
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

### 4. Rebuild the AI artifacts (optional)
```bash
python train_v3.py --eicu-dir /path/to/eicu-csvs
```
The directory must contain `patient.csv.gz`, `vitalPeriodic.csv.gz` and `vitalAperiodic.csv.gz` from the eICU-CRD Demo v2.0.1. The script writes `models/screening_model.pkl`, `models/anomaly_reference.json` and `models/model_card.json`, and refuses to run without those files rather than falling back to the synthetic dataset. scikit-learn 1.7.2, Python 3.10, `random_state=42`.

---

## 🧠 The AI layer: what shipped, what failed, what replaced it

### 1. What v2 shipped: five disease classes
The v2 dashboard loaded a Random Forest that classified a reading into one of five classes (Healthy, Asthma, Diabetes Mellitus, Heart Disease, Hypertension) and could force a "Borderline" verdict when it disagreed with the thresholds. Trained on a 60,000-row **synthetic** CSV, it scored **95.77 %** (11,492 of 12,000) on an 80/20 hold-out split, `random_state=42`, scikit-learn 1.7.2. That figure is the synthetic-CSV result for the retired model, and it is kept here only because the next section is about what happened to it.

Two things were already visible in that dataset: each class was generated with its own vitals profile, so the classes are close to linearly separable, and the four alert-flag columns are exact functions of the vitals, so the forest mostly relearned the threshold table.

### 2. Why it was retired: it does not transfer to real vitals
The model was run, unchanged, on **real charted ICU vitals** from the eICU-CRD demo. On the 152 stays with a complete set of five vitals it labelled **69 % of patients Diabetes Mellitus, 25 % Healthy, and 0 % Hypertension**, while 15 % of those same patients carry a hypertension diagnosis and 26 % a cardiac diagnosis in their chart. The five classes turned out to be **five disjoint boxes in vital-sign space**, not clinical categories, so a real patient is assigned to whichever box is nearest or widest rather than to the disease they have. Where a charted diagnosis exists, the predictions show no relationship to it.

The full test, with every table, figure and limitation, is kept below in [the cross-dataset check](#-cross-dataset-check-what-happens-on-real-icu-vitals). It is the reason the AI layer looks the way it does.

### 3. What replaced it: a screening model and an anomaly layer
Both are fitted on **real** charted vitals from the eICU-CRD demo, not on the synthetic CSV.

1. **Screening** (`models/screening_model.pkl`): the probability that one of the app's own threshold alerts is present.
2. **Anomaly** (`models/anomaly_reference.json`): per-vital robust reference ranges; a reading is flagged when one vital sits far outside them. No labels involved.

**The target.** The first attempt used "Healthy versus everything else the rule can return". On real vitals that target is degenerate: the rule flags **91 %** of ICU readings as needs-attention, mostly because a diastolic pressure under 60 mmHg is ordinary in a monitored patient, so "always say needs attention" scores 93.4 % and no model can beat it. The shipped target is **any threshold alert** (Hypoxia, Hypertension, Fever, Tachycardia, Bradycardia, Fall), which is 33 % of the 1,240 held-out readings (32.7 % by the model card's own count).

| Target | Base rate on real readings | AUROC from HR + SpO2 only | Balanced accuracy |
| :--- | ---: | ---: | ---: |
| needs attention (Healthy vs the rest) | 91 % | 0.666 | 0.506 |
| any threshold alert | 33 % | 0.755 | 0.702 |

**Training and split.** 3,328 complete-vital timepoints from the first 24 h of 107 ICU stays, labelled by running the app's own rule on them. Hold-out: 1,240 readings from 43 patients across 45 stays, split by patient so no patient appears on both sides. Missing values are passed through as missing; `HistGradientBoostingClassifier` handles them natively, so there is no imputation anywhere in the path. Adding the 60,000 synthetic rows to the training set made the real-data result worse (device-mode AUROC 0.729 against 0.755), because the synthetic CSV trips an alert on 72 % of its rows against 33 % of real ones. It is not used.

**Results on real held-out patients:**

| Inputs available | AUROC | Balanced accuracy | Recall (alerts caught) | Precision (alerts it raises) |
| :--- | ---: | ---: | ---: | ---: |
| all 5 vitals | 1.000 | 1.000 | 1.000 | 1.000 |
| BP missing | 0.845 | 0.839 | 0.689 | 0.969 |
| temperature missing | 0.902 | 0.861 | 0.741 | 0.949 |
| **device only (HR + SpO2)** | **0.755** | **0.702** | **0.427** | **0.896** |

![Screening performance by input set](docs/figures/fig_v3_screening.png)

*Figure 1: the same model, evaluated with each input set. "Device only" is the real deployment case: heart rate and SpO2 from the sensor, nothing typed in.*

Read the last row as the deployment number. With only what the hardware measures, the model reaches **AUROC 0.755** and catches **43 % of threshold alerts at 90 % precision**. It cannot see a blood pressure alert or a fever coming, because it has no blood pressure and no thermometer. That is the honest ceiling of a two-sensor device.

The first row is perfect for a reason worth naming: with all five vitals present the model is relearning a rule that is a deterministic function of those same five numbers, so it adds nothing there. Its only job is the case where vitals are missing.

**Anomaly layer.** The reference is fitted on the training patients only: per-vital median and 1.4826 × MAD, score = the largest robust z across the vitals that were actually measured, threshold = the 95th percentile of that score on the reference rows (4.05).

| Where | Readings flagged |
| :--- | ---: |
| Held-out real patients, 5 vitals | 8.4 % |
| Held-out real patients, HR + SpO2 only | 1.9 % |
| Synthetic CSV, 5 vitals | 18.5 % |

![Anomaly flag rates and outcome](docs/figures/fig_v3_anomaly.png)

*Figure 2: left, the share of readings flagged at the 95th-percentile threshold; right, in-hospital mortality by anomaly flag on the held-out stays.*

Two things follow. The synthetic CSV is not a normal population: 18.5 % of its rows fall outside the real reference range, and the burden sits where the generator put it (70.7 % of its Hypertension rows, 14.2 % of Asthma, 0 % of Healthy). And the anomaly score tracks a real outcome on the held-out stays: 5 of 15 flagged patients died in hospital against 1 of 30 unflagged (33 % against 3 %). That is a small sample; the direction is consistent with the score meaning something, and it is not evidence that the score predicts mortality. The reference is hospitalised adults, so the app scores against a **personal baseline** once 30 saved sessions exist, and says which reference it used.

### 4. What the app does differently now
* The verdict is still produced by the threshold table, in the same function, with the same thresholds.
* The old five-class forest and its scaler and label encoder are no longer loaded, and the code that could force a borderline verdict from a disease prediction is gone.
* The AI second opinion strip shows P(alert) with every entered vital, P(alert) with the hand-entered BP and temperature ignored, and the anomaly score with the vital driving it.
* An alert that rests entirely on a typed-in blood pressure or temperature is labelled as such.
* Saved sessions store P(alert) in the existing `confidence` column; the PDF calls that section "Clinical triage assessment (rule-based thresholds)".

### 5. What this does not establish
* **Not a diagnosis.** P(alert) is the probability that a threshold is crossed. It is not a probability of disease, and the app never renders it as one.
* **152 stays, one population.** The screening model is fitted on 107 ICU stays and tested on 45, all from the eICU demo. That is small, single-population and hospital-only, and the error bars are wide.
* **ICU vitals are not home vitals.** A model calibrated on monitored inpatients will be miscalibrated on a person at home. The personal-baseline path is a first step; the screening model needs recalibration on real home readings before its probabilities should be trusted.
* **No paired reference measurements.** Nothing here measures the sensor against a pulse oximeter or a cuff, which remains the gap this README names below.

---

---

## 🔬 Cross-dataset check: what happens on real ICU vitals

This is the test that retired the five-class model. It is kept in full, with its own
limitations, because it is the reason the AI layer looks the way it does.

This section answers one question: **does the 95.77 % hold up outside the synthetic CSV?**
It does not, and the reason is visible in the data rather than in the model.

The short version:

* The shipped model has never seen a real patient. On real ICU vitals it labels **69 % of patients Diabetes Mellitus, 25 % Healthy, and 0 % Hypertension**, while 23 of those same 152 patients (15 %) carry a hypertension diagnosis and 39 (26 %) a cardiac diagnosis in their chart.
* The five classes are not clinical categories in the data. They are **five disjoint boxes in vital-sign space** (Section 5). Real patients sit between the boxes, so they get assigned to whichever box is nearest or widest, not to the disease they have.
* Where the real data does carry a diagnosis, the model's predictions show **no relationship to it** (Section 7): 0 of 40 asthma patients are labelled Asthma; the Diabetes, Hypertension and Heart Disease groups are predicted at their base rate.
* **XGBoost does not beat the Random Forest** in any way that matters: 95.90 % vs 95.77 % on the same split, a 0.13-point difference whose 95 % bootstrap interval includes zero (McNemar p = 0.13). With blood pressure and temperature missing, both lose about 22 points and XGBoost's native missing-value handling is worth nothing over a median fill.

### 1. The data

**eICU Collaborative Research Database Demo v2.0.1** (PhysioNet, open access, no credentialing):
2,520 ICU stays, 1,841 patients, 186 hospitals, 2014–2015. Files used: `patient`, `vitalPeriodic`,
`vitalAperiodic`, `diagnosis`. It is a demo: it is small, it is ICU-only, and its patients are
acutely ill, which is the opposite end of the population from a home vitals monitor. That is a
limitation of the comparison, not a detail to skip.

Per stay, each vital is the **median of its readings in the first 24 hours** of the ICU stay,
after the cleaning rules in Section 2. One row per stay. Nothing is imputed: a vital that was never
charted stays missing and the stay is excluded from any evaluation that needs it.

### 2. Feature mapping, every model input, one row each

The model takes 11 columns. Five are measured in real charted data in some form, four are
deterministic functions of the vitals and can be recomputed exactly, and two do not exist at all.

| # | Model feature | eICU source | Status |
| :-- | :--- | :--- | :--- |
| 1 | Heart Rate (bpm) | `vitalPeriodic.heartrate`, median of first 24 h, kept 20–300 | **Measured** |
| 2 | SpO2 Level (%) | `vitalPeriodic.sao2` (pulse-oximetry saturation), kept 50–100 | **Measured** |
| 3 | Systolic BP | `vitalAperiodic.noninvasivesystolic` (cuff) preferred, else `vitalPeriodic.systemicsystolic` (arterial line) | **Measured**, two modalities: 1,945 stays cuff, 29 arterial-only, 365 both |
| 4 | Diastolic BP | same two columns | **Measured** |
| 5 | Body Temperature (°C) | `vitalPeriodic.temperature`; values > 45 converted from °F (2,912 readings), kept 30–43 °C | **Measured but rarely charted**: 152 of 2,520 stays (6 %) |
| 6 | Fall Detection | n/a | **Not obtainable.** eICU records a nursing *Fall Risk* assessment (804 rows), not whether a fall happened; there is no fall-event field in the tables used here |
| 7 | Data Accuracy (%) | n/a | **Not obtainable.** This column is an artefact of how the synthetic CSV was generated; it has no real counterpart |
| 8 | Heart Rate Alert | recomputed: ABNORMAL if HR < 60 or > 100 | **Derived**: the four alert columns are exact functions of the vitals (0 mismatches in 60,000 rows) |
| 9 | SpO2 Level Alert | ABNORMAL if SpO2 < 95 | **Derived** |
| 10 | Blood Pressure Alert | ABNORMAL if SBP > 140 or DBP > 90 | **Derived** |
| 11 | Temperature Alert | ABNORMAL if Temp > 37.5 °C | **Derived** |

Two inputs (Fall, Data Accuracy) cannot be sourced from real data at all. They are **not** imputed
here. They are also, empirically, noise: in the synthetic CSV Fall Detection is 5 % "Yes" in every
class and Data Accuracy has the same mean in every class, and flipping all 12,000 hold-out rows'
Fall flag changes 0.24 % of the shipped model's predictions while setting Data Accuracy to 100
changes 0.35 %. Any number produced from a model run on real data therefore carries a sensitivity
bound of about 99.3–99.8 % agreement on those two columns, and it is stated as such everywhere below.

### 3. How much real data could actually be evaluated

| Cohort | Stays | What it can support |
| :--- | ---: | :--- |
| All stays in the demo | 2,520 | nothing on its own |
| HR + SpO2 present | 2,309 | the 2-feature model (HR, SpO2), what the hardware measures |
| HR + SpO2 + BP present | 2,286 | not used: the model's feature set needs temperature as well |
| HR + SpO2 + BP + temperature present | 152 | the full 5-vital feature space, the only cohort the shipped model can be run on |
| Temperature charted at all | 152 | n/a |

Temperature is charted in 6 % of stays. That single fact is why the full-feature evaluation rests
on 152 stays, all of them from hospitals that record temperature routinely, mostly Med-Surg ICU.
It is a biased subsample and it is too small for tight confidence intervals. It is still enough to
show the model's behaviour, which is what this section reports.

### 4. Result 1, the retired five-class model on real vitals

The v2 artifact (`physio_monitor_rf_optimized.pkl`), unchanged, applied to the 152 stays with a
complete set of five vitals (Fall = 0 and Data Accuracy = 92.5, the two non-obtainable inputs, held
at values the sensitivity test above shows move at most 0.7 % of predictions):

| Predicted class | Share of 152 real ICU patients |
| :--- | ---: |
| Asthma | 5.9 % |
| Diabetes Mellitus | 69.1 % |
| Healthy | 25.0 % |
| Heart Disease | 0.0 % |
| Hypertension | 0.0 % |

Mean top-class probability 0.78: the model is confident, and wrong about
the population. These are ICU inpatients. 23 of the 152 (15 %) carry a hypertension diagnosis and 39 (26 %) a cardiac
diagnosis; the model finds **zero** hypertensives and **zero** heart-disease patients among them,
calls a quarter of them Healthy, and labels 69 % of them diabetic when 15 % actually are.

### 5. Result 2: why the classes are disjoint boxes, not diseases

Take the 1st–99th percentile range of each synthetic class on each vital. The five boxes barely
overlap, so "accuracy" on the synthetic CSV is mostly the model learning where the boxes are. Then
count how many real patients fall inside each box.

| Class | HR | SpO2 | SBP | DBP | Temp | Real ICU stays inside the box |
| :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| Asthma | 90–109 | 85–93 | 90–171 | 50–114 | 35.6–38.4 | **3.3 %** |
| Diabetes Mellitus | 80–109 | 89–100 | 90–171 | 50–114 | 37.2–38.5 | **34.9 %** |
| Healthy | 60–89 | 96–99 | 110–119 | 70–79 | 36.5–37.0 | **0.7 %** |
| Heart Disease | 100–139 | 88–100 | 140–179 | 90–109 | 35.6–38.4 | **0.0 %** |
| Hypertension | 50–119 | 89–100 | 145–199 | 95–129 | 35.6–38.4 | **0.0 %** |

Read the last column against the class names. **No real patient lands in the Hypertension
box** (SBP 145–199, DBP 95–129) because hypertensive ICU patients are treated and their pressure is
normal; **no real patient lands in the Heart Disease box** (SBP 140–179, DBP 90–109) for the same
reason; and only 0.7 % land in the Healthy box, which is a very tight rectangle (SBP 110–119,
DBP 70–79, temperature 36.5–37.0). A third of real patients land in the Diabetes box only because
it is the widest one, not because they are diabetic: 15 % of them carry a diabetes diagnosis.

![Real ICU vitals against the synthetic class ranges](docs/figures/fig1_distributions.png)

*Figure 1. Grey: real ICU vitals (n = 152). Coloured bars: 1st–99th percentile of each synthetic
class, tick at its median. The real distributions sit between and below the class boxes.*

### 6. Result 3, the distributions do not match

| Vital | Synthetic median | eICU median | KS statistic | Real stays outside the synthetic range |
| :--- | ---: | ---: | ---: | ---: |
| HR | 95.0 | 85.0 | 0.26 | 3.3 % |
| SpO2 | 96.0 | 98.0 | 0.26 | 0.7 % |
| SBP | 138.0 | 108.0 | 0.46 | 4.6 % |
| DBP | 89.0 | 61.0 | 0.70 | 13.2 % |
| Temp | 37.0 | 37.2 | 0.12 | 4.6 % |


Diastolic pressure is the clearest gap: a KS of 0.70 means the two distributions barely share a
region at all. Real ICU patients sit at a median 61 mmHg where the synthetic data sits at 89.

The four alert flags use the same thresholds on both datasets, so their rates are directly
comparable:

| Alert (share ABNORMAL) | Synthetic CSV | Real ICU stays |
| :--- | ---: | ---: |
| Heart rate | 38.3 % | 20.4 % |
| SpO2 | 42.0 % | 17.8 % |
| Blood pressure | 55.8 % | 7.2 % |
| Temperature | 25.6 % | 30.9 % |

The synthetic CSV is built so that most classes trip their own alert: 56 % of its rows have an
abnormal blood pressure. In real ICU data 7 % do. The dataset does not describe a population, it
describes five alert profiles.

### 7. Result 4, retrained on synthetic, applied to real

Two models retrained from scratch on the synthetic CSV, 80/20 split, `random_state=42`:

* **9 features**, everything obtainable from a charted record (5 vitals + the 4 derived flags).
  Synthetic hold-out accuracy **95.88 %**.
* **2 features**, HR and SpO2 only, i.e. what the ESP32 actually measures.
  Synthetic hold-out accuracy **73.17 %**.

Applied to real stays:

![Predicted class distribution](docs/figures/fig2_predicted_classes.png)

*Figure 2. Blue: the synthetic hold-out's true label distribution (even by construction). Orange
and green: the two retrained models on the 152 real stays with complete vitals. Red: the 2-feature
model on all 2,309 real stays with HR and SpO2.*

Neither retrained model produces a plausible population either. The 9-feature model repeats the
shipped model's collapse (67 % Diabetes,
0 % Hypertension). The 2-feature model spreads its
predictions more evenly. It has no blood pressure to key on, so it cannot reach the Hypertension box
by accident. Even spread is not accuracy.

#### Does the model agree with the recorded diagnoses?

The demo's `diagnosis` table records each stay's coded diagnoses. They are admission
diagnoses, multi-label, and ICU-skewed, so they cannot be turned into a five-class ground truth
without inventing a labelling rule. What they can support is a weaker question: **among patients who
carry diagnosis X, is the model more likely to say X than it is for everyone else?** If the model
carries any real signal, the answer should be yes.

| Diagnosis group | Patients | Predicted as that class | Base rate in cohort | Lift | 95 % CI |
| :--- | ---: | ---: | ---: | ---: | :--- |
| Asthma | 40 | 0.0 % | 2.4 % | 0.00× | 0.0 %–8.8 % |
| Diabetes Mellitus | 251 | 30.7 % | 30.6 % | 1.00× | 25.3 %–36.6 % |
| Hypertension | 301 | 23.6 % | 21.8 % | 1.08× | 19.1 %–28.7 % |
| Heart Disease | 412 | 8.3 % | 8.8 % | 0.94× | 6.0 %–11.3 % |


No. Asthma: 0 of 40. Diabetes: exactly the base rate. Hypertension: 24 % against a 22 % base rate,
inside the confidence interval of chance. Heart Disease: 8 % against a 9 % base rate.

![Diagnosis agreement](docs/figures/fig4_diagnosis.png)

*Figure 4. The 2-feature model's share of each diagnosis group predicted as that class, against the
class's share in the whole cohort (dotted). A model with signal would sit well to the right of the
dotted line.*

### 8. Result 5, Random Forest vs XGBoost, with and without missing vitals

Same split (`random_state=42`, 80/20), same 11 features. XGBoost tuned with a small grid
(`max_depth` 4/6/8 × `learning_rate` 0.05/0.1/0.2, 200 trees, 3-fold CV on the training split only;
best: depth 4, lr 0.05,
200 trees).

| Model | Accuracy | Macro F1 |
| :--- | ---: | ---: |
| Random Forest (shipped parameters) | 95.77 % | 0.957 |
| XGBoost, defaults | 95.65 % | 0.956 |
| XGBoost, one tuning pass | 95.90 % | 0.959 |

**The difference is noise.** The tuned XGBoost is 0.13 points better; a paired bootstrap over the
12,000 test rows puts the difference at 0.13 points with a 95 % interval of
[-0.02, 0.28], and McNemar gives p = 0.13
(56 rows only XGBoost gets right, 40 only the forest). On a
dataset whose classes are five disjoint boxes, there is nothing for a stronger learner to find.

#### With blood pressure and temperature missing

This is the case that matters for the device: it has no BP cuff and no temperature sensor, so those
two vitals, and the two alert flags derived from them, are absent for every real reading. Each
scenario hides the whole group (BP, DBP, BP alert, Temp, Temp alert) in a random share of rows, in
both train and test, and every model is scored on the same rows.

| Share of rows missing | Random Forest (median fill) | XGBoost (native NaN) | XGBoost (median fill) |
| :--- | ---: | ---: | ---: |
| 25 % | 90.27 % | 90.30 % | 90.25 % |
| 50 % | 84.56 % | 84.66 % | 84.59 % |
| 75 % | 78.69 % | 78.97 % | 78.96 % |
| 100 % | 73.24 % | 73.60 % | 73.60 % |


![Degradation under missing vitals](docs/figures/fig3_missingness.png)

*Figure 3. Accuracy against the share of rows missing blood pressure and temperature.*

Two things to take from this table. **Missing vitals cost about 22 points for every model**: the
blood pressure and temperature columns carry most of what separates Hypertension, Heart Disease and
Diabetes, and no algorithm recovers that information from nowhere. And **XGBoost's native NaN
handling is worth nothing here**: given a median fill it scores
73.60 %, the same as with NaN
passed straight through. Its 0.4-point edge over the Random Forest at 100 % missing
(73.60 % vs
73.24 %) comes from the
learner, not from how it treats missing values, and it is a rounding error next to the 22-point loss.

### 9. What cannot be evaluated, and why

Stated plainly, so nobody has to infer it from the tables:

* **Five-class accuracy on real data cannot be computed.** eICU has no column that says a patient is
  "Healthy", "Asthma", "Diabetes Mellitus", "Heart Disease" or "Hypertension" as the synthetic CSV
  means those words. Its `diagnosis` table is a multi-label list of admission diagnoses. Any
  accuracy number produced by mapping one onto the other would be invented. The diagnosis agreement
  table above is the honest weaker substitute, and it shows no signal.
* **The shipped model cannot be run on real data without two invented inputs.** Fall Detection and
  Data Accuracy do not exist outside the synthetic CSV. The run in Section 4 holds them at fixed
  values and is labelled as such; the sensitivity bound is 99.3 % prediction agreement.
* **The full 5-vital feature space is only reachable for 152 of 2,520 stays** because temperature is
  charted in 6 % of them. The 2,286-stay cohort with HR, SpO2 and BP cannot feed a model that
  requires temperature without imputing it, so it is not used for the 5-vital evaluation.
* **eICU is the wrong population for a home monitor.** ICU patients are acutely ill and heavily
  instrumented; a home user is not. A model that looked good on eICU would still not be validated
  for this device. This comparison can only show that the synthetic result does not transfer, not
  what a good real-data result would look like.
* **Nothing here says the model is harmful in the app.** The app's verdict comes from the threshold
  table, and the model is only allowed to nudge a borderline case. This section is about the
  headline number in the README, not about the triage logic.

### 10. What would actually move this project forward

1. **Collect real paired readings.** A few dozen measurements with a reference pulse oximeter and
   cuff, logged with the device's own output, would let the README report measurement error instead
   of dataset accuracy. That is the number a clinical reviewer looks for.
2. **Make the ML a screening task with two classes**, "needs attention" vs "in range", defined by
   the same thresholds the app already uses, and evaluate that against real charted vitals. A binary
   target is defensible on eICU; five disease names are not.
3. **Keep the threshold triage as the verdict.** It is the part of the system whose behaviour can be
   argued for, and the model cannot name a disease from five vitals regardless of its accuracy.

### Reproducing

Data: `eicu-crd-demo` v2.0.1 from PhysioNet (`patient`, `vitalPeriodic`, `vitalAperiodic`,
`diagnosis`), used under its open-access licence; downloaded 2026-12-10. Cleaning rules are in
Section 2. Models: scikit-learn 1.7.2 (the repo's pinned version), XGBoost 3.2.0,
Python 3.10, `random_state=42` throughout. Scripts and the per-stay feature table are available on
request.

---

---

## ⚠️ Limitations and ethics
* Academic prototype. **Not a medical device**, not validated against reference instruments, and not a substitute for clinical judgement.
* No measurement of accuracy against a pulse oximeter, a cuff or a manual rep count yet. That is the honest gap in this project.
* Sessions are stored unencrypted in a local SQLite file (`physio_sessions.db`) and are not anonymised. Do not put real patient data in it. The file is gitignored.
* The pain index is a geometric heuristic on face landmarks, not a pain scale.
* The ECG plot is generated, not recorded.

---

* **P(alert) is not a probability of disease.** It is the probability that one of the app's own thresholds is crossed, and the app never renders it as anything else.
* **The AI layer is fitted on 152 ICU stays** (107 training, 45 held out), from one demo dataset, in one care setting. The numbers in [the AI layer](#-the-ai-layer-what-shipped-what-failed-what-replaced-it) carry wide error bars that the section does not compute.
* **ICU vitals are not home vitals.** The screening model is calibrated on monitored inpatients; it needs recalibration on real home readings before its probabilities should be trusted. The anomaly layer switches to a personal baseline after 30 saved sessions for that reason.
* The anomaly score's mortality observation (5 of 15 flagged patients against 1 of 30 unflagged, held out) rests on 45 stays. It is reported as an observation, not as a validated predictor.

---

## 👨‍💻 Author
**Mohamed Ayman** — AI Engineer | Embedded Biomedical Systems
