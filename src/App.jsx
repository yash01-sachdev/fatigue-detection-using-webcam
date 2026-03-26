import { useEffect, useRef, useState, useCallback } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { getEARFromMediaPipe } from "./utils/earCalculator";
import { getFatigueLevel } from "./utils/fatigueLogic";
import { getSmoothedHeadPose, getHeadPoseStatus, resetHeadPoseCalibration } from "./utils/headPoseEstimator";
import Calibration from "./utils/Calibration";
import Dashboard from "./components/Dashboard_Medical";

function App() {
  const videoRef      = useRef(null);
  const canvasRef     = useRef(null);
  const landmarkerRef = useRef(null);
  const animFrameId   = useRef(null);
  const lastVideoTime = useRef(-1);
  const streamRef     = useRef(null); // ✅ keep stream reference alive

  const closedFrames    = useRef(0);
  const blinkCountRef   = useRef(0);
  const blinkTimestamps = useRef([]);
  const earHistory      = useRef([]);

  const [status, setStatus]           = useState("Loading MediaPipe...");
  const [ear, setEar]                 = useState("0.000");
  const [blinkCount, setBlinkCount]   = useState(0);
  const [blinksPerMin, setBlinksPerMin] = useState(0); // ✅ accurate blinks/min
  const [fatigueLevel, setFatigueLevel] = useState("ALERT");
  const [mediaReady, setMediaReady]   = useState(false);
  const [headPose, setHeadPose]       = useState({ pitch: 0, yaw: 0, roll: 0 });
  const [headStatus, setHeadStatus]   = useState("NORMAL");

  const [earThreshold, setEarThreshold] = useState(() => {
    const saved = localStorage.getItem("ear_threshold");
    return saved ? parseFloat(saved) : null;
  });

  // ── Load MediaPipe + webcam ──────────────────────────────
  useEffect(() => {
    const load = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );
        const faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "CPU",
          },
          outputFaceBlendshapes: false,
          runningMode: "VIDEO",
          numFaces: 1,
        });
        landmarkerRef.current = faceLandmarker;

        // ✅ Get stream and store in ref so it survives screen switches
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 },
        });
        streamRef.current = stream;

        // Attach to video (whichever is currently mounted)
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current.play().then(() => {
              setMediaReady(true);
              setStatus("Webcam active...");
            });
          };
        }
      } catch (err) {
        setStatus("Error: " + err.message);
        console.error(err);
      }
    };
    load();
    return () => {
      if (animFrameId.current) cancelAnimationFrame(animFrameId.current);
    };
  }, []);

  // ✅ Whenever videoRef mounts (screen switch), re-attach the stream
  // This runs when earThreshold changes (calibration → main screen)
  useEffect(() => {
    if (!streamRef.current || !videoRef.current) return;
    if (videoRef.current.srcObject === streamRef.current) return; // already attached

    videoRef.current.srcObject = streamRef.current;
    videoRef.current.play().catch(() => {});
  });

  // ── Detection loop ───────────────────────────────────────
  const handleVideoPlay = useCallback(() => {
    if (earThreshold === null) return;

    const video  = videoRef.current;
    const canvas = canvasRef.current;
    const ctx    = canvas.getContext("2d");

    canvas.width  = video.videoWidth  || 1280;
    canvas.height = video.videoHeight || 720;

    const W = canvas.width;
    const H = canvas.height;

    const LEFT_EYE_CONNECTIONS  = [[33,160],[160,158],[158,133],[133,153],[153,144],[144,33]];
    const RIGHT_EYE_CONNECTIONS = [[362,385],[385,387],[387,263],[263,373],[373,380],[380,362]];

    const drawEye = (landmarks, connections, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      connections.forEach(([a, b]) => {
        ctx.beginPath();
        ctx.moveTo(landmarks[a].x * W, landmarks[a].y * H);
        ctx.lineTo(landmarks[b].x * W, landmarks[b].y * H);
        ctx.stroke();
      });
    };

    const drawDot = (lm, color = "#fff") => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(lm.x * W, lm.y * H, 2, 0, Math.PI * 2);
      ctx.fill();
    };

    const detect = () => {
      animFrameId.current = requestAnimationFrame(detect);
      if (!landmarkerRef.current) return;
      if (video.currentTime === lastVideoTime.current) return;
      lastVideoTime.current = video.currentTime;

      let results;
      try {
        results = landmarkerRef.current.detectForVideo(video, performance.now());
      } catch (e) {
        console.error("Detection error:", e);
        return;
      }

      ctx.clearRect(0, 0, W, H);

      if (results?.faceLandmarks?.length > 0) {
        const lm = results.faceLandmarks[0];

        drawEye(lm, LEFT_EYE_CONNECTIONS,  "#00ff88");
        drawEye(lm, RIGHT_EYE_CONNECTIONS, "#00ff88");
        lm.forEach(p => drawDot(p, "rgba(255,255,255,0.15)"));

        const scaled     = lm.map(p => ({ x: p.x * W, y: p.y * H }));
        const currentEAR = getEARFromMediaPipe(scaled);
        const pose       = getSmoothedHeadPose(scaled, W, H);
        const poseStatus = getHeadPoseStatus(pose.pitch, pose.yaw, pose.roll);

        setHeadPose(pose);
        setHeadStatus(poseStatus);

        if (isNaN(currentEAR)) {
          setStatus("EAR error — check landmark indices");
          return;
        }

        earHistory.current.push(currentEAR);
        if (earHistory.current.length > 30) earHistory.current.shift();
        const minEAR = Math.min(...earHistory.current).toFixed(3);

        const isEyeClosed = currentEAR < earThreshold;
        if (isEyeClosed) {
          closedFrames.current += 1;
        } else {
          if (closedFrames.current >= 1 && closedFrames.current <= 10) {
            blinkCountRef.current += 1;
            blinkTimestamps.current.push(Date.now());
            setBlinkCount(blinkCountRef.current);
          }
          closedFrames.current = 0;
        }

        const now = Date.now();
        blinkTimestamps.current = blinkTimestamps.current.filter(t => now - t < 60000);
        const bpm = blinkTimestamps.current.length;

        // ✅ Set accurate blinks per minute separately
        setBlinksPerMin(bpm);

        const level = getFatigueLevel(closedFrames.current, bpm);
        setEar(currentEAR.toFixed(3));
        setFatigueLevel(level);
        setStatus(
          `EAR: ${currentEAR.toFixed(3)} | threshold: ${earThreshold} | min: ${minEAR} | blinks/min: ${bpm}`
        );
      } else {
        setStatus("No face detected — look at camera");
      }
    };

    detect();
  }, [earThreshold]);

  // ── Start detection after calibration ───────────────────
  useEffect(() => {
    if (earThreshold !== null && mediaReady) {
      if (animFrameId.current) cancelAnimationFrame(animFrameId.current);

      const start = async () => {
        // ✅ Use existing stream — don't request camera again
        if (streamRef.current && videoRef.current) {
          videoRef.current.srcObject = streamRef.current;
          try { await videoRef.current.play(); } catch (e) {}
        }

        closedFrames.current    = 0;
        blinkCountRef.current   = 0;
        blinkTimestamps.current = [];
        earHistory.current      = [];
        setBlinkCount(0);
        setBlinksPerMin(0);
        setFatigueLevel("ALERT");
        handleVideoPlay();
      };

      start();
    }
  }, [earThreshold, mediaReady, handleVideoPlay]);

  // ── Recalibrate ─────────────────────────────────────────
  const handleRecalibrate = () => {
    if (animFrameId.current) cancelAnimationFrame(animFrameId.current);

    localStorage.removeItem("ear_threshold");
    localStorage.removeItem("ear_open");
    localStorage.removeItem("ear_blink");
    resetHeadPoseCalibration();

    // ✅ Don't touch stream or mediaReady
    // Just reset threshold — calibration screen mounts with stream still alive
    setEarThreshold(null);
  };

  // ── Calibration screen ───────────────────────────────────
  if (earThreshold === null) {
    return (
      <>
        {/* ✅ Real dimensions so videoWidth/videoHeight work for EAR collection */}
        <video
          ref={videoRef}
          autoPlay
          muted
          style={{
            position: "fixed", opacity: 0, pointerEvents: "none",
            width: "640px", height: "360px",
            top: "-9999px", left: "-9999px",
          }}
        />
        <Calibration
          landmarkerRef={landmarkerRef}
          videoRef={videoRef}
          onComplete={(threshold) => {
            setEarThreshold(threshold);
          }}
        />
      </>
    );
  }

  // ── Main screen ──────────────────────────────────────────
  return (
    <Dashboard
      videoRef={videoRef}
      canvasRef={canvasRef}
      status={status}
      ear={ear}
      blinkCount={blinksPerMin}  // ✅ accurate blinks/min not cumulative
      fatigueLevel={fatigueLevel}
      earThreshold={earThreshold}
      headStatus={headStatus}
      onRecalibrate={handleRecalibrate}
    />
  );
}

export default App;
