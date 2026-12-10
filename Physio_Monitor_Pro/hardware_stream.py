import time
import serial
import serial.tools.list_ports

# A reading is only "current" for this long. The ESP32 sends a packet every few
# hundred milliseconds; once the stream goes quiet (finger lifted, firmware
# stalls, cable half-seated) the last numbers are cleared instead of frozen on
# screen, because a stale number shown as current is worse than no number.
SIGNAL_TIMEOUT_S = 3.0


def list_available_ports() -> list[str]:
    """Return available serial COM ports sorted with COM6 prioritized if present."""
    ports = [p.device for p in serial.tools.list_ports.comports()]
    if not ports:
        return ["COM6", "COM4", "COM3"]
    if "COM6" in ports:
        ports.remove("COM6")
        ports.insert(0, "COM6")
    return ports


def open_serial_port(port: str, baud_rate: int, existing_ser=None):
    """Safely close any stale serial handle and open the requested COM port."""
    if existing_ser is not None:
        try:
            if existing_ser.is_open:
                existing_ser.close()
                time.sleep(0.15)
        except Exception:
            pass

    try:
        ser = serial.Serial(
            port=port,
            baudrate=int(baud_rate),
            timeout=0.05,
            write_timeout=0.5,
        )
        time.sleep(0.2)
        ser.reset_input_buffer()
        return ser, ""
    except Exception as exc:
        return None, (
            f"تعذر فتح المنفذ '{port}' (تأكد من إغلاق Serial Monitor في Arduino IDE). "
            f"التفاصيل: {exc}"
        )


def close_serial_port(ser) -> None:
    """Safely close an active serial connection."""
    if ser is not None:
        try:
            if ser.is_open:
                ser.close()
        except Exception:
            pass


def read_arduino_vitals(ser, current_vitals: dict) -> dict:
    """Read real-time ESP32/Arduino vitals and never present a stale number as current.

    Every accepted packet stamps `last_packet_ts` with a monotonic clock. If no
    valid packet has arrived for SIGNAL_TIMEOUT_S seconds, the reading is cleared
    to a no-signal state (`hr`/`spo2` = 0.0, `finger_detected` = False) so the UI
    shows "no signal" instead of the last values it happened to see.

    A packet of 0,0 / NO_SENSOR clears the reading immediately; an out-of-range
    packet is treated as a lost pulse, not as a vital sign.
    """
    updated = current_vitals.copy()
    now = time.monotonic()
    updated.setdefault("last_packet_ts", None)

    if ser is None or not ser.is_open:
        updated["sensor_status"] = "DISCONNECTED"
        updated["finger_detected"] = False
        updated["hr"] = 0.0
        updated["spo2"] = 0.0
        updated["signal_age_s"] = None
        return updated

    try:
        while ser.in_waiting > 0:
            raw_line = ser.readline().decode("utf-8", errors="ignore").strip()
            if not raw_line:
                continue

            if raw_line == "NO_SENSOR":
                updated["sensor_status"] = "NO_SENSOR"
                updated["finger_detected"] = False
                updated["hr"] = 0.0
                updated["spo2"] = 0.0
                updated["last_packet_ts"] = now
                continue

            parts = [p.strip() for p in raw_line.split(",")]
            try:
                hr = float(parts[0])
                spo2 = float(parts[1])
            except (ValueError, IndexError):
                # One malformed line must not abort the rest of the buffer.
                continue

            if hr == 0.0 or spo2 == 0.0:
                updated["sensor_status"] = "WAITING_FINGER"
                updated["finger_detected"] = False
                updated["hr"] = 0.0
                updated["spo2"] = 0.0
                updated["last_packet_ts"] = now
            elif 45.0 <= hr <= 190.0 and 75.0 <= spo2 <= 100.0:
                updated["sensor_status"] = "ACTIVE"
                updated["finger_detected"] = True
                updated["hr"] = round(hr, 1)
                updated["spo2"] = round(spo2, 1)
                updated["last_packet_ts"] = now
                if len(parts) >= 3:
                    try:
                        temp_c = float(parts[2])
                    except ValueError:
                        temp_c = None
                    if temp_c is not None and 34.0 <= temp_c <= 42.0:
                        updated["temp"] = round(temp_c, 1)
            else:
                # Sensor is streaming but the values are not physiological:
                # the finger moved or the pulse was lost. Clear, do not hold.
                updated["sensor_status"] = "WAITING_FINGER"
                updated["finger_detected"] = False
                updated["hr"] = 0.0
                updated["spo2"] = 0.0
                updated["last_packet_ts"] = now
    except Exception:
        pass

    last = updated.get("last_packet_ts")
    age = None if last is None else (now - last)
    updated["signal_age_s"] = None if age is None else round(age, 1)

    if age is None or age > SIGNAL_TIMEOUT_S:
        # The stream went quiet. Nothing on screen may claim to be current.
        if updated.get("sensor_status") != "NO_SENSOR":
            updated["sensor_status"] = "NO_SIGNAL"
        updated["finger_detected"] = False
        updated["hr"] = 0.0
        updated["spo2"] = 0.0

    return updated
