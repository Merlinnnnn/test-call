import { useEffect, useMemo, useState } from "react";
import "./App.css";

const formatTime = () =>
  new Date().toLocaleTimeString("vi-VN", { hour12: false });

function App() {
  const [statusText, setStatusText] = useState("Sẵn sàng");
  const [videoState, setVideoState] = useState("Idle");
  const [audioState, setAudioState] = useState("Idle");
  const [audioStatus, setAudioStatus] = useState("Chưa kết nối");
  const [phoneValue, setPhoneValue] = useState("");
  const [logs, setLogs] = useState([
    { id: crypto.randomUUID(), message: "Hệ thống sẵn sàng", time: formatTime() },
  ]);

  const [videoStream, setVideoStream] = useState(null);
  const [audioStream, setAudioStream] = useState(null);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [audioMuted, setAudioMuted] = useState(false);
  const [backendStatus, setBackendStatus] = useState("Đang kết nối...");

  const log = (message) => {
    setLogs((prev) => [
      { id: crypto.randomUUID(), message, time: formatTime() },
      ...prev,
    ]);
  };

  const canUseMedia = useMemo(
    () => Boolean(navigator?.mediaDevices?.getUserMedia),
    []
  );

  useEffect(() => {
    let active = true;

    const fetchStatus = async () => {
      try {
        const response = await fetch("http://localhost:4000/api/status");
        const data = await response.json();
        if (active) {
          setBackendStatus(`Online • ${data.uptime}s`);
        }
      } catch (error) {
        if (active) {
          setBackendStatus("Backend chưa chạy");
        }
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, 10000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (videoStream) {
        videoStream.getTracks().forEach((track) => track.stop());
      }
      if (audioStream) {
        audioStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [videoStream, audioStream]);

  const startVideo = async () => {
    if (!canUseMedia) {
      log("Trình duyệt không hỗ trợ camera/mic");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      setVideoStream(stream);
      setVideoState("Live");
      setStatusText("Đang trong phiên video");
      log("Bắt đầu phiên gọi video");
    } catch (error) {
      log(`Không thể bật camera/mic: ${error.message}`);
    }
  };

  const endVideo = () => {
    if (videoStream) {
      videoStream.getTracks().forEach((track) => track.stop());
    }
    setVideoStream(null);
    setVideoState("Idle");
    setStatusText("Sẵn sàng");
    setVideoEnabled(true);
    setMicEnabled(true);
    log("Kết thúc phiên gọi video");
  };

  const toggleCamera = () => {
    if (!videoStream) return;
    const next = !videoEnabled;
    videoStream.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
    setVideoEnabled(next);
    log(next ? "Bật camera" : "Tắt camera");
  };

  const toggleMic = () => {
    if (!videoStream) return;
    const next = !micEnabled;
    videoStream.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    setMicEnabled(next);
    log(next ? "Bật mic" : "Tắt mic");
  };

  const startAudio = async () => {
    const number = phoneValue.trim();
    if (!number) {
      log("Vui lòng nhập số nội bộ trước khi gọi");
      return;
    }
    if (!canUseMedia) {
      log("Trình duyệt không hỗ trợ mic");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setAudioStream(stream);
      setAudioState("Active");
      setAudioStatus(`Đang gọi ${number}`);
      setStatusText("Đang gọi điện");
      log(`Bắt đầu cuộc gọi tới ${number}`);
    } catch (error) {
      log(`Không thể bật mic: ${error.message}`);
    }
  };

  const endAudio = () => {
    if (audioStream) {
      audioStream.getTracks().forEach((track) => track.stop());
    }
    setAudioStream(null);
    setAudioState("Idle");
    setAudioStatus("Chưa kết nối");
    setStatusText("Sẵn sàng");
    setAudioMuted(false);
    log("Đã kết thúc cuộc gọi điện");
  };

  const toggleAudioMute = () => {
    if (!audioStream) return;
    const next = !audioMuted;
    audioStream.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
    setAudioMuted(next);
    log(next ? "Đã tắt mic cuộc gọi" : "Đã bật mic cuộc gọi");
  };

  return (
    <div className="page">
      <div className="bg-glow" aria-hidden="true"></div>
      <header className="hero">
        <div>
          <p className="eyebrow">Trạm liên lạc nội bộ</p>
          <h1>Call Station</h1>
          <p className="subtitle">
            UI tạm cho gọi video và gọi điện — WebRTC nội bộ, không dùng dịch vụ
            bên thứ ba.
          </p>
        </div>
        <div className="status">
          <div className="dot" aria-hidden="true"></div>
          <span>{statusText}</span>
        </div>
      </header>

      <section className="info-bar">
        <div>
          <p className="label">Backend</p>
          <p className="info-value">{backendStatus}</p>
        </div>
        <div>
          <p className="label">Thiết bị</p>
          <p className="info-value">
            {canUseMedia ? "Sẵn sàng camera/mic" : "Thiếu quyền hoặc không hỗ trợ"}
          </p>
        </div>
      </section>

      <main className="grid">
        <section className="card">
          <div className="card-header">
            <h2>Gọi video</h2>
            <span className="badge">{videoState}</span>
          </div>
          <div className="preview">
            {videoStream ? (
              <video
                autoPlay
                playsInline
                muted
                ref={(node) => {
                  if (node) node.srcObject = videoStream;
                }}
              />
            ) : (
              <div className="placeholder">
                <div className="camera-icon" aria-hidden="true"></div>
                <p>Chưa bật camera</p>
              </div>
            )}
          </div>
          <div className="controls">
            <button className="primary" onClick={startVideo} disabled={!!videoStream}>
              Bắt đầu
            </button>
            <button className="ghost" onClick={toggleCamera} disabled={!videoStream}>
              {videoEnabled ? "Tắt camera" : "Bật camera"}
            </button>
            <button className="ghost" onClick={toggleMic} disabled={!videoStream}>
              {micEnabled ? "Tắt mic" : "Bật mic"}
            </button>
            <button className="danger" onClick={endVideo} disabled={!videoStream}>
              Kết thúc
            </button>
          </div>
          <p className="note">
            Demo dùng luồng nội bộ: bật/tắt camera, mic để mô phỏng phiên gọi.
          </p>
        </section>

        <section className="card">
          <div className="card-header">
            <h2>Gọi điện</h2>
            <span className="badge">{audioState}</span>
          </div>
          <div className="dial">
            <input
              type="tel"
              placeholder="Nhập số nội bộ"
              value={phoneValue}
              onChange={(event) => setPhoneValue(event.target.value)}
              disabled={!!audioStream}
            />
            <button className="primary" onClick={startAudio} disabled={!!audioStream}>
              Gọi
            </button>
          </div>
          <div className="audio-panel">
            <div className="wave" aria-hidden="true"></div>
            <div>
              <p className="label">Trạng thái cuộc gọi</p>
              <p className="call-status">{audioStatus}</p>
            </div>
          </div>
          <div className="controls">
            <button className="ghost" onClick={toggleAudioMute} disabled={!audioStream}>
              {audioMuted ? "Bật mic" : "Tắt mic"}
            </button>
            <button className="danger" onClick={endAudio} disabled={!audioStream}>
              Gác máy
            </button>
          </div>
          <p className="note">
            Chế độ gọi điện chỉ dùng âm thanh; hỗ trợ mute để mô phỏng.
          </p>
        </section>

        <section className="card wide">
          <div className="card-header">
            <h2>Nhật ký hoạt động</h2>
            <span className="badge">Local</span>
          </div>
          <div className="log">
            {logs.map((entry) => (
              <div className="log-entry" key={entry.id}>
                [{entry.time}] {entry.message}
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="footer">
        <p>Phiên bản nội bộ • Không lưu dữ liệu • Không dùng dịch vụ bên thứ ba</p>
      </footer>
    </div>
  );
}

export default App;
