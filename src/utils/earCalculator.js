function dist(p1, p2) {
    return Math.sqrt((p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2);
  }
  
  // MediaPipe eye landmark indices (from the 478-point mesh)
  // Left eye:  [33, 160, 158, 133, 153, 144]
  // Right eye: [362, 385, 387, 263, 373, 380]
  // These 6 points per eye are the standard EAR points from MediaPipe
  
  export function calculateEAR(p1, p2, p3, p4, p5, p6) {
    return (dist(p2, p6) + dist(p3, p5)) / (2.0 * dist(p1, p4));
  }
  
  export function getEARFromMediaPipe(landmarks) {
    // Left eye landmarks
    const leftEAR = calculateEAR(
      landmarks[33],
      landmarks[160],
      landmarks[158],
      landmarks[133],
      landmarks[153],
      landmarks[144]
    );
  
    // Right eye landmarks
    const rightEAR = calculateEAR(
      landmarks[362],
      landmarks[385],
      landmarks[387],
      landmarks[263],
      landmarks[373],
      landmarks[380]
    );
  
    return (leftEAR + rightEAR) / 2.0;
  }