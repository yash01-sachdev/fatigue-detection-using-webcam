import { useEffect, useRef, useState } from "react";

// ── Session timer ─────────────────────────────────────────
function useSessionTimer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const h = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const s = String(seconds % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

// ── Sound alert ───────────────────────────────────────────
function useDrowsyAlert(fatigueLevel) {
  const lastAlert = useRef(0);
  useEffect(() => {
    if (fatigueLevel !== "DROWSY") return;
    const now = Date.now();
    if (now - lastAlert.current < 5000) return;
    lastAlert.current = now;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35].forEach(delay => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = "sine";
        osc.frequency.setValueAtTime(660, ctx.currentTime + delay);
        gain.gain.setValueAtTime(0, ctx.currentTime + delay);
        gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + delay + 0.02);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + delay + 0.2);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 0.25);
      });
    } catch (e) {}
  }, [fatigueLevel]);
}

// ── Fatigue score ─────────────────────────────────────────
function computeFatigueScore(fatigueLevel, headStatus) {
  let base =
    fatigueLevel === "DROWSY"  ? 80
    : fatigueLevel === "WARNING" ? 45
    : 10;
  if (headStatus === "NODDING")    base = Math.min(100, base + 15);
  if (headStatus === "DISTRACTED") base = Math.min(100, base + 10);
  return base;
}

// ── EKG pulse line ────────────────────────────────────────
function PulseLine({ color }) {
  return (
    <svg viewBox="0 0 200 32" style={{ width: "100%", height: 28 }}>
      <polyline
        points="0,16 25,16 35,4 45,28 55,16 80,16 95,16 105,6 115,26 125,16 150,16 200,16"
        fill="none" stroke={color} strokeWidth="1.5"
        strokeLinecap="round" strokeLinejoin="round"
        style={{ filter: `drop-shadow(0 0 3px ${color})` }}
      >
        <animate attributeName="stroke-dasharray"
          from="0,400" to="400,0" dur="1.5s" repeatCount="indefinite" />
      </polyline>
    </svg>
  );
}

// ── Circular gauge ────────────────────────────────────────
function FatigueGauge({ score, fatigueLevel }) {
  const radius = 44;
  const circ   = 2 * Math.PI * radius;
  const fill   = circ - (score / 100) * circ;
  const color  =
    fatigueLevel === "DROWSY"  ? "#e53935"
    : fatigueLevel === "WARNING" ? "#f59e0b"
    : "#10b981";

  return (
    <div style={{ position: "relative", width: 110, height: 110, flexShrink: 0 }}>
      <svg width="110" height="110" style={{ transform: "rotate(-90deg)" }}>
        <circle cx="55" cy="55" r={radius}
          fill="none" stroke="#e5e7eb" strokeWidth="7" />
        <circle cx="55" cy="55" r={radius}
          fill="none" stroke={color} strokeWidth="7"
          strokeDasharray={circ} strokeDashoffset={fill}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.8s ease, stroke 0.5s ease" }}
        />
      </svg>
      <div style={{
        position: "absolute", inset: 0,
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
      }}>
        <span style={{
          fontFamily: "'DM Mono', monospace", fontSize: "1.8rem",
          fontWeight: 500, color, lineHeight: 1, transition: "color 0.5s",
        }}>{score}</span>
        <span style={{
          fontSize: "0.5rem", color: "#9ca3af", letterSpacing: "0.12em",
          marginTop: "2px", fontFamily: "'DM Sans', sans-serif",
          textTransform: "uppercase",
        }}>Index</span>
      </div>
    </div>
  );
}

// ── Header stat pill ──────────────────────────────────────
function StatPill({ label, value, color }) {
  return (
    <div style={{
      background: "white", border: "1px solid #e5e7eb",
      borderRadius: "10px", padding: "8px 18px",
      display: "flex", flexDirection: "column", gap: "2px",
      boxShadow: "0 1px 3px rgba(0,0,0,0.04)", flexShrink: 0,
    }}>
      <span style={{
        fontSize: "0.55rem", color: "#9ca3af",
        textTransform: "uppercase", letterSpacing: "0.12em",
        fontFamily: "'DM Sans', sans-serif",
      }}>{label}</span>
      <span style={{
        fontFamily: "'DM Mono', monospace",
        fontSize: "1.45rem", fontWeight: 500,
        color: color || "#111827", transition: "color 0.3s",
        lineHeight: 1.2,
      }}>{value}</span>
    </div>
  );
}

// ── Status badge ──────────────────────────────────────────
function StatusBadge({ level }) {
  const config = {
    ALERT:   { color: "#10b981", bg: "#d1fae5", label: "Alert",   icon: "●" },
    WARNING: { color: "#f59e0b", bg: "#fef3c7", label: "Warning", icon: "▲" },
    DROWSY:  { color: "#e53935", bg: "#fee2e2", label: "Drowsy",  icon: "⚠" },
  }[level] || { color: "#9ca3af", bg: "#f3f4f6", label: level, icon: "●" };

  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: "6px",
      background: config.bg, borderRadius: "999px",
      padding: "5px 14px", border: `1px solid ${config.color}44`,
    }}>
      <span style={{
        color: config.color, fontSize: "0.75rem",
        animation: level === "DROWSY" ? "medpulse 0.8s infinite" : "none",
      }}>{config.icon}</span>
      <span style={{
        fontFamily: "'DM Sans', sans-serif", fontWeight: 600,
        fontSize: "0.78rem", color: config.color, letterSpacing: "0.05em",
      }}>{config.label.toUpperCase()}</span>
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────
export default function Dashboard({
  videoRef, canvasRef, status,
  ear, blinkCount, fatigueLevel,
  earThreshold, headStatus, onRecalibrate,
}) {
  useDrowsyAlert(fatigueLevel);
  const sessionTime  = useSessionTimer();
  const fatigueScore = computeFatigueScore(fatigueLevel, headStatus);

  const isDrowsy  = fatigueLevel === "DROWSY";
  const isWarning = fatigueLevel === "WARNING";

  const accentColor =
    isDrowsy  ? "#e53935"
    : isWarning ? "#f59e0b"
    : "#10b981";

  const headColor =
    headStatus === "NORMAL"        ? "#10b981"
    : headStatus === "CALIBRATING" ? "#9ca3af"
    : "#e53935";

  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=DM+Mono:wght@400;500&display=swap"
        rel="stylesheet" />

      <style>{`
        @keyframes medpulse {
          0%,100% { opacity:1; transform:scale(1); }
          50%      { opacity:0.5; transform:scale(0.95); }
        }
        @keyframes fadein {
          from { opacity:0; transform:translateY(6px); }
          to   { opacity:1; transform:translateY(0); }
        }
        *, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }
        html, body, #root { height:100%; width:100%; overflow:hidden; }
      `}</style>

      <div style={{
        height: "100vh", width: "100vw",
        background: "#f1f5f9",
        fontFamily: "'DM Sans', sans-serif",
        display: "flex", flexDirection: "column",
        overflow: "hidden",
      }}>

        {/* ── Top nav ── */}
        <header style={{
          background: "white",
          borderBottom: "1px solid #e5e7eb",
          padding: "0 24px",
          display: "flex", alignItems: "center",
          justifyContent: "space-between",
          height: "62px", flexShrink: 0,
          boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
          gap: "16px",
        }}>

          {/* Brand */}
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 }}>
            <div style={{
              width: 32, height: 32, borderRadius: "9px",
              background: accentColor, transition: "background 0.5s",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <span style={{ color: "white", fontSize: "1rem" }}>◎</span>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.92rem", color: "#111827" }}>
                Fatigue Monitor
              </div>
              <div style={{ fontSize: "0.55rem", color: "#9ca3af", letterSpacing: "0.08em" }}>
                OCULAR FATIGUE DETECTION SYSTEM
              </div>
            </div>
          </div>

          {/* Stats row */}
          <div style={{
            display: "flex", alignItems: "center",
            gap: "8px", flex: 1, justifyContent: "center",
          }}>
            <StatPill
              label="EAR Value" value={ear}
              color={parseFloat(ear) < parseFloat(earThreshold) ? "#e53935" : "#10b981"}
            />
            <StatPill
              label="Blinks / min" value={blinkCount}
              color={blinkCount > 25 ? "#f59e0b" : "#10b981"}
            />
            <StatPill
              label="Head Pose"
              value={headStatus === "CALIBRATING" ? "Init..." : headStatus}
              color={headColor}
            />
            <StatPill label="Session"   value={sessionTime}  color="#374151" />
            <StatPill label="Threshold" value={earThreshold} color="#6b7280" />
          </div>

          {/* Live + recalibrate */}
          <div style={{ display: "flex", alignItems: "center", gap: "14px", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <div style={{
                width: 7, height: 7, borderRadius: "50%",
                background: accentColor, transition: "background 0.5s",
                animation: "medpulse 1.5s infinite",
              }} />
              <span style={{ fontSize: "0.62rem", color: "#6b7280", fontWeight: 500 }}>
                LIVE
              </span>
            </div>
            <button
              onClick={onRecalibrate}
              style={{
                background: "white", border: "1px solid #e5e7eb",
                borderRadius: "8px", color: "#6b7280",
                padding: "7px 16px", fontSize: "0.72rem",
                fontWeight: 500, cursor: "pointer",
                fontFamily: "'DM Sans', sans-serif", transition: "all 0.2s",
              }}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = accentColor;
                e.currentTarget.style.color = accentColor;
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = "#e5e7eb";
                e.currentTarget.style.color = "#6b7280";
              }}
            >↺ Recalibrate</button>
          </div>
        </header>

        {/* ── Body ── */}
        <div style={{
          flex: 1, display: "flex", gap: "14px",
          padding: "14px", overflow: "hidden",
          animation: "fadein 0.4s ease",
        }}>

          {/* ── Left sidebar ── */}
          <div style={{
            width: "210px", flexShrink: 0,
            display: "flex", flexDirection: "column", gap: "12px",
          }}>

            {/* Score card */}
            <div style={{
              background: "white", borderRadius: "14px",
              border: "1px solid #e5e7eb", padding: "18px 14px",
              display: "flex", flexDirection: "column",
              alignItems: "center", gap: "12px",
              boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
            }}>
              <FatigueGauge score={fatigueScore} fatigueLevel={fatigueLevel} />
              <StatusBadge level={fatigueLevel} />
              <div style={{
                width: "100%",
                opacity: isDrowsy ? 1 : 0.3,
                transition: "opacity 0.5s",
              }}>
                <PulseLine color={accentColor} />
              </div>
            </div>

            {/* Clinical note */}
            <div style={{
              background: isDrowsy ? "#fee2e2" : isWarning ? "#fef3c7" : "#d1fae5",
              borderRadius: "12px", padding: "14px",
              border: `1px solid ${accentColor}33`,
              transition: "all 0.5s", flexShrink: 0,
            }}>
              <div style={{
                fontSize: "0.68rem", fontWeight: 700,
                color: accentColor, marginBottom: "6px",
              }}>
                {isDrowsy ? "⚠ Clinical Alert" : isWarning ? "△ Advisory" : "✓ Normal"}
              </div>
              <div style={{ fontSize: "0.68rem", color: "#374151", lineHeight: 1.6 }}>
                {isDrowsy
                  ? "Significant fatigue detected. Immediate break recommended."
                  : isWarning
                  ? "Early fatigue signs present. Monitor closely."
                  : "All indicators within normal parameters."}
              </div>
            </div>

            {/* System info */}
            <div style={{
              background: "white", borderRadius: "12px",
              border: "1px solid #e5e7eb", padding: "12px 14px",
              boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
            }}>
              <div style={{
                fontSize: "0.55rem", color: "#9ca3af",
                letterSpacing: "0.1em", textTransform: "uppercase",
                marginBottom: "8px",
              }}>System Info</div>
              {[
                ["Engine",    "MediaPipe"],
                ["Landmarks", "478 pts"],
                ["Signals",   "EAR + Head Pose"],
                ["Threshold", earThreshold],
              ].map(([k, v]) => (
                <div key={k} style={{
                  display: "flex", justifyContent: "space-between",
                  padding: "4px 0", borderBottom: "1px solid #f9fafb",
                }}>
                  <span style={{ fontSize: "0.65rem", color: "#9ca3af" }}>{k}</span>
                  <span style={{
                    fontSize: "0.65rem", color: "#374151",
                    fontFamily: "'DM Mono', monospace",
                  }}>{v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Main video area ── */}
          <div style={{
            flex: 1, display: "flex", flexDirection: "column",
            gap: "10px", minWidth: 0, alignItems: "center",
          }}>

            {/* Status strip */}
            <div style={{
              width: "100%", background: "white", borderRadius: "10px",
              border: "1px solid #e5e7eb", padding: "7px 14px",
              display: "flex", alignItems: "center", gap: "8px",
              boxShadow: "0 1px 3px rgba(0,0,0,0.04)", flexShrink: 0,
            }}>
              <span style={{ color: accentColor, transition: "color 0.5s", fontSize: "0.8rem" }}>◎</span>
              <span style={{
                flex: 1, fontFamily: "'DM Mono', monospace",
                fontSize: "0.62rem", color: "#6b7280",
              }}>{status}</span>
            </div>

            {/* ── Video — 4:3 ratio, centered, tall ── */}
            <div style={{
              position: "relative",
              // 4:3 aspect ratio — much better for face framing
              aspectRatio: "4 / 3",
              // Take up as much height as possible without overflow
              height: "calc(100% - 44px)",
              maxHeight: "calc(100vh - 140px)",
              background: "#111827",
              borderRadius: "16px",
              overflow: "hidden",
              border: isDrowsy ? "2px solid #e53935" : "1px solid #e2e8f0",
              boxShadow: isDrowsy
                ? "0 0 0 4px rgba(229,57,53,0.15), 0 8px 32px rgba(0,0,0,0.2)"
                : "0 4px 24px rgba(0,0,0,0.1)",
              transition: "all 0.4s ease",
            }}>

              {/* CAM label */}
              <div style={{
                position: "absolute", top: 14, left: 14, zIndex: 5,
                background: "rgba(0,0,0,0.5)", backdropFilter: "blur(8px)",
                borderRadius: "6px", padding: "5px 12px",
                display: "flex", alignItems: "center", gap: "6px",
              }}>
                <div style={{
                  width: 6, height: 6, borderRadius: "50%",
                  background: accentColor, transition: "background 0.5s",
                  animation: "medpulse 1.5s infinite",
                }} />
                <span style={{
                  color: "white", fontSize: "0.6rem",
                  fontFamily: "'DM Mono', monospace", letterSpacing: "0.12em",
                }}>CAM · LIVE</span>
              </div>

              {/* Fatigue score badge */}
              <div style={{
                position: "absolute", top: 14, right: 14, zIndex: 5,
                background: "rgba(0,0,0,0.5)", backdropFilter: "blur(8px)",
                borderRadius: "6px", padding: "5px 14px",
                display: "flex", alignItems: "center", gap: "8px",
              }}>
                <span style={{
                  color: "#9ca3af", fontSize: "0.56rem",
                  fontFamily: "'DM Sans', sans-serif", letterSpacing: "0.1em",
                }}>FATIGUE</span>
                <span style={{
                  color: accentColor, fontFamily: "'DM Mono', monospace",
                  fontSize: "1.1rem", fontWeight: 500, transition: "color 0.5s",
                }}>
                  {fatigueScore}
                  <span style={{ fontSize: "0.6rem", color: "#6b7280" }}>/100</span>
                </span>
              </div>

              <video ref={videoRef} autoPlay muted style={{
                position: "absolute", inset: 0,
                width: "100%", height: "100%",
                objectFit: "cover",
              }} />
              <canvas ref={canvasRef} style={{
                position: "absolute", inset: 0,
                width: "100%", height: "100%",
              }} />

              {/* Drowsy overlay */}
              {isDrowsy && (
                <div style={{
                  position: "absolute", inset: 0, zIndex: 6,
                  background: "rgba(229,57,53,0.07)",
                  display: "flex", alignItems: "flex-end",
                  justifyContent: "center", paddingBottom: "28px",
                }}>
                  <div style={{
                    background: "white", border: "2px solid #e53935",
                    borderRadius: "12px", padding: "14px 32px",
                    display: "flex", alignItems: "center", gap: "12px",
                    boxShadow: "0 8px 32px rgba(229,57,53,0.25)",
                    animation: "medpulse 0.8s infinite",
                  }}>
                    <span style={{ fontSize: "1.4rem" }}>⚠</span>
                    <div>
                      <div style={{ fontWeight: 700, color: "#e53935", fontSize: "0.9rem" }}>
                        Fatigue Alert
                      </div>
                      <div style={{ fontSize: "0.7rem", color: "#6b7280" }}>
                        Please take a break immediately
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
