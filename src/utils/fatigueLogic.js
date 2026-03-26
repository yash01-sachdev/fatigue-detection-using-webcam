
export const DROWSY_FRAMES = 15;

export function getFatigueLevel(consecutiveClosedFrames, blinksPerMinute) {
  if (consecutiveClosedFrames >= DROWSY_FRAMES) return "DROWSY";
  if (blinksPerMinute > 25)                     return "WARNING";
  return "ALERT";
}