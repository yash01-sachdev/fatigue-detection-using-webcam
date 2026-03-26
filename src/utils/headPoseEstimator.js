// Geometry-based head pose — no solvePnP, no matrix math

const poseHistory = { pitch: [], yaw: [], roll: [] };
const SMOOTH_FRAMES = 20;

function smoothed(arr) {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function dist(p1, p2) {
  return Math.sqrt((p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2);
}

export function getSmoothedHeadPose(landmarks, videoWidth, videoHeight) {
  // Key landmarks
  const noseTip      = landmarks[1];
  const chin         = landmarks[152];
  const leftEye      = landmarks[33];
  const rightEye     = landmarks[263];
  const foreHead     = landmarks[10];   // top of head

  // ── YAW (left/right turn) ─────────────────────────────────
  // Nose should be centered between eyes when looking straight
  // If nose shifts left/right relative to eye midpoint → yaw
  const eyeMidX = (leftEye.x + rightEye.x) / 2;
  const faceWidth = dist(leftEye, rightEye);
  // Normalize: 0 = centered, positive = looking right, negative = left
  const rawYaw = ((noseTip.x - eyeMidX) / faceWidth) * 100;

  // ── PITCH (up/down nod) ───────────────────────────────────
  // Compare nose position relative to eye-to-chin vertical range
  const eyeMidY    = (leftEye.y + rightEye.y) / 2;
  const faceHeight = dist(foreHead, chin);
  // How far nose has dropped below eye line, normalized
  const rawPitch   = ((noseTip.y - eyeMidY) / faceHeight) * 100;

  // ── ROLL (head tilt) ──────────────────────────────────────
  // Angle of the line between two eyes — 0 = level
  const rawRoll = Math.atan2(
    rightEye.y - leftEye.y,
    rightEye.x - leftEye.x
  ) * (180 / Math.PI);

  // Push to smoothing buffer
  poseHistory.pitch.push(rawPitch);
  poseHistory.yaw.push(rawYaw);
  poseHistory.roll.push(rawRoll);

  if (poseHistory.pitch.length > SMOOTH_FRAMES) poseHistory.pitch.shift();
  if (poseHistory.yaw.length   > SMOOTH_FRAMES) poseHistory.yaw.shift();
  if (poseHistory.roll.length  > SMOOTH_FRAMES) poseHistory.roll.shift();

  return {
    pitch: smoothed(poseHistory.pitch),
    yaw:   smoothed(poseHistory.yaw),
    roll:  smoothed(poseHistory.roll),
  };
}

// ── Calibrate neutral pose on first N frames ──────────────
// So "your normal sitting position" is always the baseline
let neutralPitch = null;
let neutralYaw   = null;
let calibFrames  = 0;
const CALIB_FRAMES = 60; // first 2 seconds = neutral baseline

export function getHeadPoseStatus(pitch, yaw, roll) {
  // Build neutral baseline from first 60 frames
  if (calibFrames < CALIB_FRAMES) {
    neutralPitch = neutralPitch === null ? pitch : (neutralPitch + pitch) / 2;
    neutralYaw   = neutralYaw   === null ? yaw   : (neutralYaw   + yaw)   / 2;
    calibFrames++;
    return "CALIBRATING";
  }

  // Compare against neutral — not against hardcoded 0
  const pitchDelta = pitch - neutralPitch;
  const yawDelta   = Math.abs(yaw - neutralYaw);

  if (pitchDelta > 8)   return "NODDING";      // head dropped forward
  if (yawDelta   > 15)  return "DISTRACTED";   // looking sideways
  return "NORMAL";
}

export function resetHeadPoseCalibration() {
  neutralPitch = null;
  neutralYaw   = null;
  calibFrames  = 0;
  poseHistory.pitch = [];
  poseHistory.yaw   = [];
  poseHistory.roll  = [];
}