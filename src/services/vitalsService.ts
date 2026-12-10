/**
 * Vitals domain: parsing a sensor line and opening the USB serial stream.
 *
 * The device sends one line per reading, for example
 *   HR:98 SpO2:96 SYS:120 DIA:80 TEMP:36.8
 * Backend path (future): a websocket at {API_BASE_URL}/vitals/stream feeding
 * the same Reading objects into the monitor page.
 */
import { parseSerialLine } from "../utils/serial";

export { parseSerialLine };

export const isSerialSupported = (): boolean => typeof navigator !== "undefined" && !!navigator.serial;

export const SERIAL_BAUD_RATES = [9600, 57600, 115200, 230400] as const;

export interface SerialHandle {
  /** Resolves when the reader loop stops, for any reason. */
  done: Promise<void>;
  /** Closes the reader and the port. Safe to call twice. */
  close: () => Promise<void>;
}

/**
 * Opens the browser port picker, opens the port and streams parsed lines.
 * `onLine` receives every non-empty line; the caller decides how to merge it.
 */
export async function openVitalStream(options: {
  baudRate: number;
  onLine: (line: string) => void;
}): Promise<SerialHandle> {
  const serial = navigator.serial;
  if (!serial) throw new Error("This browser has no USB serial support.");

  const port = await serial.requestPort();
  await port.open({ baudRate: options.baudRate });

  const decoder = new TextDecoderStream();
  const pipe = port.readable!.pipeTo(decoder.writable as WritableStream<Uint8Array>).catch(() => undefined);
  const reader = decoder.readable.getReader();
  let closed = false;

  const done = (async () => {
    let buffer = "";
    try {
      for (;;) {
        const { value, done: finished } = await reader.read();
        if (finished) break;
        buffer += value;
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";
        lines.forEach((line) => options.onLine(line));
      }
    } catch {
      /* the port was closed or unplugged */
    } finally {
      await pipe;
    }
  })();

  return {
    done,
    close: async () => {
      if (closed) return;
      closed = true;
      try {
        await reader.cancel();
      } catch {
        /* reader already gone */
      }
      try {
        await port.close();
      } catch {
        /* port already closed */
      }
    },
  };
}
