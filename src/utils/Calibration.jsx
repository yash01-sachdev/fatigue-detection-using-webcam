import { useEffect, useRef, useState } from "react";
import { getEARFromMediaPipe } from "../utils/earCalculator";

const STEPS = [
  {
    id: "open",
    instruction: "👁️ Keep your eyes OPEN naturally",
    sub: "Look directly at the camera. Don't stare — just normal open eyes.",
    duration: 4000,
    color: "#00ff88",
  },
  {
    id: "blink",
    instruction: "😑 Blink normally several times",
    sub: "Blink at your natural pace for a few seconds.",
    duration: 5000,
    color: "#ffcc00",
  },
];

export default function Calibration({ landmarkerRef, videoRef, onComplete }) {
  const [stepIndex, setStepIndex]   = useState(-1);
  const [progress, setProgress]     = useState(0);
  const [currentEAR, setCurrentEAR] = useState(null);
  const [done, setDone]             = useState(false);
  const [results, setResults]       = useState({});
  const [streamReady, setStreamReady] = useState(false); // ✅ track stream state

  const earSamplesRef  = useRef([]);
  const animFrameRef   = useRef(null);
  const lastVideoTime  = useRef(-1);
  const stepStartTime  = useRef(null);

  // ✅ Wait for video stream to be actually flowing before enabling Start
  useEffect(() => {
    const checkStream = () => {
      const video = videoRef.current;
      if (!video) return;

      // Video is ready when it has real dimensions and is playing
      if (video.videoWidth > 0 && video.readyState >= 2) {
        setStreamReady(true);
        return;
      }

      // Try to play it if it's not already
      if (video.paused && video.srcObject) {
        video.play().catch(() => {});
      }

      // Keep checking every 200ms until ready
      setTimeout(checkStream, 200);
    };

    checkStream();
  }, [videoRef]);

  // ── Run a single calibration step ──────────────────────
  const runStep = (index) => {
    const step = STEPS[index];
    earSamplesRef.current = [];
    stepStartTime.current = performance.now();
    lastVideoTime.current = -1;

    const collect = () => {
      const video = videoRef.current;

      // ✅ Hard guard — don't proceed until stream has real dimensions
      if (!video || !landmarkerRef.current || video.videoWidth === 0 || video.readyState < 2) {
        animFrameRef.current = requestAnimationFrame(collect);
        return;
      }

      const W = video.videoWidth;
      const H = video.videoHeight;

      if (video.currentTime !== lastVideoTime.current) {
        lastVideoTime.current = video.currentTime;
        try {
          const result = landmarkerRef.current.detectForVideo(video, performance.now());
          if (result?.faceLandmarks?.length > 0) {
            const lm     = result.faceLandmarks[0];
            const scaled = lm.map(p => ({ x: p.x * W, y: p.y * H }));
            const ear    = getEARFromMediaPipe(scaled);
            if (!isNaN(ear) && ear > 0) {
              earSamplesRef.current.push(ear);
              setCurrentEAR(ear.toFixed(3));
            }
          }
        } catch (e) {}
      }

      const elapsed = performance.now() - stepStartTime.current;
      const pct     = Math.min((elapsed / step.duration) * 100, 100);
      setProgress(pct);

      if (elapsed < step.duration) {
        animFrameRef.current = requestAnimationFrame(collect);
      } else {
        // Step done — compute average
        const samples = earSamplesRef.current;
        const avg = samples.length
          ? samples.reduce((a, b) => a + b, 0) / samples.length
          : null;

        setResults(prev => ({ ...prev, [step.id]: avg }));

        const nextIndex = index + 1;
        if (nextIndex < STEPS.length) {
          setTimeout(() => {
            setStepIndex(nextIndex);
            runStep(nextIndex);
          }, 800);
        } else {
          setDone(true);
        }
      }
    };

    animFrameRef.current = requestAnimationFrame(collect);
  };

  const handleStart = () => {
    setStepIndex(0);
    runStep(0);
  };

  // ── Save threshold when done ────────────────────────────
  useEffect(() => {
    if (!done) return;
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);

    const openEAR  = results.open;
    const blinkEAR = results.blink;

    if (openEAR && blinkEAR) {
      const threshold = ((openEAR + blinkEAR) / 2).toFixed(4);
      localStorage.setItem("ear_threshold", threshold);
      localStorage.setItem("ear_open",      openEAR.toFixed(4));
      localStorage.setItem("ear_blink",     blinkEAR.toFixed(4));
      setTimeout(() => onComplete(parseFloat(threshold)), 1200);
    } else {
      // ✅ If samples were empty, retry calibration automatically
      console.warn("Calibration collected no samples — retrying");
      setTimeout(() => {
        setDone(false);
        setResults({});
        setStepIndex(0);
        runStep(0);
      }, 1500);
    }
  }, [done]);

  useEffect(() => {
    return () => { if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current); };
  }, []);

  const step = STEPS[stepIndex] ?? null;

  // ── Intro screen ────────────────────────────────────────
  if (stepIndex === -1) {
    return (
      <div style={styles.wrapper}>
        <div style={styles.card}>
          <div style={styles.emoji}>🎯</div>
          <h2 style={styles.title}>Calibrate for your eyes</h2>
          <p style={styles.sub}>
            Everyone's eyes are different. This 10-second calibration sets the
            blink threshold specifically for your face so detection is accurate.
          </p>
          <div style={styles.stepList}>
            {STEPS.map((s, i) => (
              <div key={s.id} style={styles.stepRow}>
                <span style={styles.stepNum}>{i + 1}</span>
                <span style={styles.stepText}>{s.instruction}</span>
                <span style={styles.stepDur}>{s.duration / 1000}s</span>
              </div>
            ))}
          </div>

          {/* ✅ Show stream status — button disabled until ready */}
          {!streamReady ? (
            <div style={styles.waitingMsg}>
              <span style={styles.waitingDot} /> Initializing camera...
            </div>
          ) : (
            <button style={styles.btn} onClick={handleStart}>
              Start Calibration →
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── Done screen ─────────────────────────────────────────
  if (done) {
    const openEAR  = results.open?.toFixed(3)  ?? "–";
    const blinkEAR = results.blink?.toFixed(3) ?? "–";
    const thresh   = results.open && results.blink
      ? ((results.open + results.blink) / 2).toFixed(3)
      : "–";

    return (
      <div style={styles.wrapper}>
        <div style={styles.card}>
          <div style={styles.emoji}>✅</div>
          <h2 style={styles.title}>Calibration complete!</h2>
          <div style={styles.resultGrid}>
            <div style={styles.resultBox}>
              <span style={styles.resultLabel}>Open EAR</span>
              <span style={{ ...styles.resultVal, color: "#00ff88" }}>{openEAR}</span>
            </div>
            <div style={styles.resultBox}>
              <span style={styles.resultLabel}>Blink EAR</span>
              <span style={{ ...styles.resultVal, color: "#ffcc00" }}>{blinkEAR}</span>
            </div>
            <div style={styles.resultBox}>
              <span style={styles.resultLabel}>Threshold set</span>
              <span style={{ ...styles.resultVal, color: "#ff4444" }}>{thresh}</span>
            </div>
          </div>
          <p style={{ color: "#888", fontSize: "0.85rem", marginTop: "12px" }}>
            Starting detector...
          </p>
        </div>
      </div>
    );
  }

  // ── Active step screen ──────────────────────────────────
  return (
    <div style={styles.wrapper}>
      <div style={styles.card}>
        <div style={styles.stepIndicator}>
          Step {stepIndex + 1} of {STEPS.length}
        </div>
        <div style={styles.emoji}>
          {stepIndex === 0 ? "👁️" : "😑"}
        </div>
        <h2 style={{ ...styles.title, color: step.color }}>
          {step.instruction}
        </h2>
        <p style={styles.sub}>{step.sub}</p>

        {currentEAR && (
          <div style={styles.earLive}>
            Live EAR: <span style={{ color: step.color }}>{currentEAR}</span>
          </div>
        )}

        <div style={styles.progressTrack}>
          <div style={{
            ...styles.progressFill,
            width: `${progress}%`,
            backgroundColor: step.color,
          }} />
        </div>
        <p style={{ color: "#666", fontSize: "0.8rem", marginTop: "6px" }}>
          {Math.ceil((step.duration - (progress / 100) * step.duration) / 1000)}s remaining
        </p>
      </div>
    </div>
  );
}

const styles = {
  wrapper: {
    display: "flex", alignItems: "center", justifyContent: "center",
    minHeight: "100vh", backgroundColor: "#0d0d2b",
  },
  card: {
    backgroundColor: "#1a1a3e", border: "1px solid #333",
    borderRadius: "16px", padding: "40px",
    maxWidth: "480px", width: "90%",
    textAlign: "center", fontFamily: "Arial, sans-serif",
  },
  emoji:  { fontSize: "3rem", marginBottom: "12px" },
  title:  { color: "white", fontSize: "1.4rem", marginBottom: "10px", fontWeight: "bold" },
  sub:    { color: "#aaa", fontSize: "0.9rem", lineHeight: "1.5", marginBottom: "20px" },
  stepList:   { textAlign: "left", marginBottom: "24px" },
  stepRow:    { display: "flex", alignItems: "center", gap: "12px", marginBottom: "10px" },
  stepNum: {
    backgroundColor: "#00ff88", color: "#0d0d2b",
    borderRadius: "50%", width: "24px", height: "24px",
    display: "flex", alignItems: "center", justifyContent: "center",
    fontSize: "0.8rem", fontWeight: "bold", flexShrink: 0,
  },
  stepText: { color: "white", fontSize: "0.9rem", flex: 1 },
  stepDur:  { color: "#666", fontSize: "0.8rem" },
  btn: {
    backgroundColor: "#00ff88", color: "#0d0d2b",
    border: "none", borderRadius: "8px",
    padding: "12px 32px", fontSize: "1rem",
    fontWeight: "bold", cursor: "pointer", width: "100%",
  },
  waitingMsg: {
    display: "flex", alignItems: "center", justifyContent: "center",
    gap: "8px", color: "#555", fontSize: "0.85rem",
    padding: "12px", border: "1px solid #222",
    borderRadius: "8px", backgroundColor: "#111",
  },
  waitingDot: {
    width: 8, height: 8, borderRadius: "50%",
    backgroundColor: "#444", display: "inline-block",
    animation: "pulse 1s infinite",
  },
  stepIndicator: { color: "#555", fontSize: "0.8rem", marginBottom: "12px" },
  earLive:       { color: "#888", fontSize: "1rem", marginBottom: "16px" },
  progressTrack: {
    height: "8px", backgroundColor: "#333",
    borderRadius: "4px", overflow: "hidden", marginTop: "8px",
  },
  progressFill: {
    height: "100%", borderRadius: "4px", transition: "width 0.1s linear",
  },
  resultGrid: { display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" },
  resultBox: {
    backgroundColor: "#0d0d2b", borderRadius: "10px",
    padding: "12px 20px", display: "flex",
    flexDirection: "column", gap: "4px",
  },
  resultLabel: { color: "#666", fontSize: "0.75rem" },
  resultVal:   { fontSize: "1.4rem", fontWeight: "bold" },
};
