/**
 * Computer-vision domain: pose and face landmarks, camera access and the
 * per-frame rehabilitation metrics.
 *
 * Everything runs inside the browser with MediaPipe. This module is the only
 * import path the pages use, so a server-side inference endpoint can replace
 * the local models later without touching a component.
 */
export { loadLandmarkers } from "../vision/landmarkers";
export type { Landmarkers } from "../vision/landmarkers";
export { drawOverlay, freshMetrics, updateMetrics, exerciseConfig } from "../vision/analysis";
export type { Detection, Metrics, Stage } from "../vision/analysis";
export { CameraError, classifyCameraError, listCameras, openCamera } from "../vision/camera";
export type { CameraFailure } from "../vision/camera";
