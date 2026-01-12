import { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const formatTime = () =>
  new Date().toLocaleTimeString("vi-VN", { hour12: false });

const makeId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const getWsUrl = () => {
  const scheme = window.location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${window.location.host}/ws`;
};

const isSecureOrigin = () => {
  const host = window.location.hostname;
  return (
    window.isSecureContext || host === "localhost" || host === "127.0.0.1"
  );
};

function App() {
  const [statusText, setStatusText] = useState("Sẵn sàng");
  const [videoState, setVideoState] = useState("Idle");
  const [audioState, setAudioState] = useState("Idle");
  const [audioStatus, setAudioStatus] = useState("Chưa kết nối");
  const [phoneValue, setPhoneValue] = useState("");
  const [roomInput, setRoomInput] = useState("");
  const [currentRoom, setCurrentRoom] = useState("");
  const [roomStatus, setRoomStatus] = useState("Chưa tham gia phòng");
  const [peerStatus, setPeerStatus] = useState("Chưa có người vào");
  const [backendStatus, setBackendStatus] = useState("Đang kết nối...");
  const [logs, setLogs] = useState([
    { id: makeId(), message: "Hệ thống sẵn sàng", time: formatTime() },
  ]);

  const [videoStream, setVideoStream] = useState(null);
  const [audioStream, setAudioStream] = useState(null);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [audioMuted, setAudioMuted] = useState(false);
  const [remoteStream, setRemoteStream] = useState(null);

  const wsRef = useRef(null);
  const pcRef = useRef(null);
  const remoteIdRef = useRef(null);
  const localStreamRef = useRef(null);
  const videoStreamRef = useRef(null);
  const audioStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);

  const log = (message) => {
    setLogs((prev) => [
      { id: makeId(), message, time: formatTime() },
      ...prev,
    ]);
  };

  const mediaReady = useMemo(
    () => Boolean(navigator?.mediaDevices?.getUserMedia),
    []
  );
  const secureOrigin = useMemo(() => isSecureOrigin(), []);
  const canUseMedia = mediaReady && secureOrigin;
  const deviceStatus = useMemo(() => {
    if (!mediaReady) return "Trình duyệt không hỗ trợ camera/mic";
    if (!secureOrigin) return "Cần HTTPS hoặc localhost để cấp quyền";
    return "Sẵn sàng camera/mic";
  }, [mediaReady, secureOrigin]);

  useEffect(() => {
    let active = true;

    const fetchStatus = async () => {
      try {
        const response = await fetch("/api/status");
        const data = await response.json();
        if (active) {
          setBackendStatus(`Online - ${data.uptime}s`);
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
    videoStreamRef.current = videoStream;
  }, [videoStream]);

  useEffect(() => {
    audioStreamRef.current = audioStream;
  }, [audioStream]);

  useEffect(() => {
    return () => {
      if (videoStreamRef.current) {
        videoStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (pcRef.current) {
        pcRef.current.close();
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const logMediaIssue = () => {
    if (!mediaReady) {
      log("Trình duyệt không hỗ trợ camera/mic");
      return;
    }
    if (!secureOrigin) {
      log("Cần HTTPS hoặc localhost để cấp quyền camera/mic");
    }
  };

  const hasLiveTracks = (stream) =>
    Boolean(stream && stream.getTracks().some((track) => track.readyState === "live"));

  const hasLiveVideoTracks = (stream) =>
    Boolean(
      stream &&
        stream.getVideoTracks().some((track) => track.readyState === "live")
    );

  const resetLocalVideoState = (stream) => {
    if (localStreamRef.current === stream) {
      localStreamRef.current = null;
    }
    setVideoStream((current) => (current === stream ? null : current));
    setVideoState("Idle");
    setStatusText("Sẵn sàng");
    setVideoEnabled(true);
    setMicEnabled(true);
  };

  const handleLocalTrackEnded = (stream, kind) => {
    log(`Track ended: ${kind}`);
    if (!hasLiveTracks(stream)) {
      resetLocalVideoState(stream);
      return;
    }
    if (kind === "video" && !hasLiveVideoTracks(stream)) {
      resetLocalVideoState(stream);
    }
  };

  const attachLocalTrackHandlers = (stream) => {
    stream.oninactive = () => {
      log("Stream inactive");
      resetLocalVideoState(stream);
    };
    stream.getTracks().forEach((track) => {
      track.onended = () => handleLocalTrackEnded(stream, track.kind);
      track.onmute = () => {
        log(`Track muted: ${track.kind}`);
      };
      track.onunmute = () => {
        log(`Track unmuted: ${track.kind}`);
      };
    });
  };

  const startVideo = async () => {
    if (!canUseMedia) {
      logMediaIssue();
      return;
    }

    try {
      if (videoStream) {
        videoStream.getTracks().forEach((track) => track.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      attachLocalTrackHandlers(stream);
      setVideoStream(stream);
      localStreamRef.current = stream;
      setVideoState("Live");
      setStatusText("Đang trong phiên video");
      log("Bắt đầu phiên gọi video");
    } catch (error) {
      log(`Không thể bật camera/mic: ${error.message}`);
    }
  };

  const endVideo = () => {
    if (currentRoom) {
      leaveRoom();
      return;
    }
    if (videoStream) {
      videoStream.getTracks().forEach((track) => track.stop());
    }
    setVideoStream(null);
    if (localStreamRef.current === videoStream) {
      localStreamRef.current = null;
    }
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
      logMediaIssue();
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

  const flushCandidates = async () => {
    if (!pcRef.current || !pcRef.current.remoteDescription) return;
    const pending = pendingCandidatesRef.current;
    pendingCandidatesRef.current = [];
    for (const candidate of pending) {
      try {
        await pcRef.current.addIceCandidate(candidate);
      } catch (error) {
        log(`ICE lỗi: ${error.message}`);
      }
    }
  };

  const createPeerConnection = (remoteId) => {
    const pc = new RTCPeerConnection({ iceServers: [] });

    pc.onicecandidate = (event) => {
      if (event.candidate && wsRef.current && remoteId) {
        wsRef.current.send(
          JSON.stringify({
            type: "candidate",
            target: remoteId,
            candidate: event.candidate,
          })
        );
      }
    };

    pc.onconnectionstatechange = () => {
      setPeerStatus(pc.connectionState);
    };

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        setRemoteStream(stream);
      }
    };

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    pcRef.current = pc;
    return pc;
  };

  const ensureLocalStream = async () => {
    if (localStreamRef.current) return localStreamRef.current;
    if (videoStream) {
      localStreamRef.current = videoStream;
      return videoStream;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });
    attachLocalTrackHandlers(stream);
    localStreamRef.current = stream;
    return stream;
  };

  const leaveRoom = () => {
    if (wsRef.current) {
      wsRef.current.send(JSON.stringify({ type: "leave" }));
      wsRef.current.close();
    }

    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    remoteIdRef.current = null;
    setRemoteStream(null);
    setCurrentRoom("");
    setRoomStatus("Đã rời phòng");
    setPeerStatus("Chưa có người vào");
    setVideoStream(null);
    setVideoState("Idle");
    setStatusText("Sẵn sàng");
  };

  const connectToRoom = async (roomId) => {
    if (!roomId) return;
    if (currentRoom) {
      log("Đang ở trong phòng, hãy rời phòng trước khi vào phòng mới");
      return;
    }
    if (!canUseMedia) {
      logMediaIssue();
      return;
    }

    try {
      const stream = await ensureLocalStream();
      setVideoStream(stream);
      setVideoState("Live");
      setStatusText("Đang trong phiên video");
    } catch (error) {
      log(`Không thể bật camera/mic: ${error.message}`);
      return;
    }

    const ws = new WebSocket(getWsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "join", roomId }));
      setRoomStatus(`Đang vào phòng ${roomId}`);
    };

    ws.onmessage = async (event) => {
      const data = JSON.parse(event.data);

      if (data.type === "error") {
        log(`Lỗi phòng: ${data.message}`);
        setRoomStatus(`Lỗi: ${data.message}`);
        ws.close();
        return;
      }

      if (data.type === "joined") {
        setCurrentRoom(data.roomId);
        setRoomStatus(`Đang trong phòng ${data.roomId}`);
        log(`Đã vào phòng ${data.roomId}`);
        if (data.peers?.length) {
          setPeerStatus("Đang kết nối");
        }
        return;
      }

      if (data.type === "peer-joined") {
        remoteIdRef.current = data.peerId;
        setPeerStatus("Đang kết nối");
        const pc = createPeerConnection(data.peerId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        ws.send(
          JSON.stringify({
            type: "offer",
            target: data.peerId,
            sdp: offer,
          })
        );
        return;
      }

      if (data.type === "offer") {
        remoteIdRef.current = data.from;
        const pc = createPeerConnection(data.from);
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        await flushCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        ws.send(
          JSON.stringify({
            type: "answer",
            target: data.from,
            sdp: answer,
          })
        );
        return;
      }

      if (data.type === "answer") {
        if (pcRef.current) {
          await pcRef.current.setRemoteDescription(
            new RTCSessionDescription(data.sdp)
          );
          await flushCandidates();
        }
        return;
      }

      if (data.type === "candidate") {
        if (!data.candidate) return;
        if (pcRef.current && pcRef.current.remoteDescription) {
          try {
            await pcRef.current.addIceCandidate(data.candidate);
          } catch (error) {
            log(`ICE lỗi: ${error.message}`);
          }
        } else {
          pendingCandidatesRef.current.push(data.candidate);
        }
        return;
      }

      if (data.type === "peer-left") {
        if (pcRef.current) {
          pcRef.current.close();
          pcRef.current = null;
        }
        remoteIdRef.current = null;
        setRemoteStream(null);
        setPeerStatus("Peer rời phòng");
        log("Người kia đã rời phòng");
      }
    };

    ws.onclose = () => {
      setRoomStatus("Mất kết nối phòng");
    };
  };

  const handleCreateRoom = async () => {
    try {
      const response = await fetch("/api/rooms", { method: "POST" });
      const data = await response.json();
      if (data.roomId) {
        setRoomInput(data.roomId);
        connectToRoom(data.roomId);
      }
    } catch (error) {
      log(`Không thể tạo phòng: ${error.message}`);
    }
  };

  const handleJoinRoom = () => {
    const roomId = roomInput.trim();
    if (!roomId) {
      log("Nhập mã phòng trước khi tham gia");
      return;
    }
    connectToRoom(roomId);
  };

  const isVideoLive = hasLiveVideoTracks(videoStream);

  return (
    <div className="page">
      <div className="bg-glow" aria-hidden="true"></div>
      <header className="hero">
        <div>
          <p className="eyebrow">Trạm liên lạc nội bộ</p>
          <h1>Call Station</h1>
          <p className="subtitle">
            UI tạm cho gọi video và gọi điện - WebRTC nội bộ, không dùng dịch vụ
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
          <p className="info-value">{deviceStatus}</p>
        </div>
        <div>
          <p className="label">Phòng</p>
          <p className="info-value">{roomStatus}</p>
        </div>
      </section>

      <main className="grid">
        <section className="card">
          <div className="card-header">
            <h2>Phòng gọi 1-1</h2>
            <span className="badge">LAN</span>
          </div>
          <div className="room-controls">
            <input
              type="text"
              placeholder="Nhập mã phòng"
              value={roomInput}
              onChange={(event) => setRoomInput(event.target.value)}
              disabled={Boolean(currentRoom)}
            />
            <button
              className="primary"
              onClick={handleCreateRoom}
              disabled={Boolean(currentRoom)}
            >
              Tạo phòng
            </button>
            <button
              className="ghost"
              onClick={handleJoinRoom}
              disabled={Boolean(currentRoom)}
            >
              Tham gia
            </button>
          </div>
          <div className="room-status">
            <div>
              <p className="label">Mã phòng</p>
              <p className="info-value">{currentRoom || "Chưa có"}</p>
            </div>
            <div>
              <p className="label">Kết nối</p>
              <p className="info-value">{peerStatus}</p>
            </div>
          </div>
          <div className="controls">
            <button className="danger" onClick={leaveRoom} disabled={!currentRoom}>
              Rời phòng
            </button>
          </div>
          <p className="note">
            Tạo phòng, gửi mã cho người khác trong LAN. Chỉ lưu tạm trong BE.
          </p>
        </section>

        <section className="card">
          <div className="card-header">
            <h2>Gọi video</h2>
            <span className="badge">{videoState}</span>
          </div>
          <div className="preview">
            {isVideoLive ? (
              <video
                autoPlay
                playsInline
                muted
                ref={(node) => {
                  if (!node) return;
                  if (node.srcObject !== videoStream) {
                    node.srcObject = videoStream;
                  }
                  node.onloadedmetadata = () => {
                    node.play().catch(() => {});
                  };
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
            <button className="primary" onClick={startVideo} disabled={isVideoLive}>
              Bắt đầu
            </button>
            <button className="ghost" onClick={toggleCamera} disabled={!isVideoLive}>
              {videoEnabled ? "Tắt camera" : "Bật camera"}
            </button>
            <button className="ghost" onClick={toggleMic} disabled={!isVideoLive}>
              {micEnabled ? "Tắt mic" : "Bật mic"}
            </button>
            <button className="danger" onClick={endVideo} disabled={!videoStream}>
              Kết thúc
            </button>
          </div>
          <p className="note">
            Demo tương tác local: bật/tắt camera, mic để mô phỏng.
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

        <section className="card">
          <div className="card-header">
            <h2>Remote stream</h2>
            <span className="badge">WebRTC</span>
          </div>
          <div className="preview">
            {remoteStream ? (
              <video
                autoPlay
                playsInline
                ref={(node) => {
                  if (!node) return;
                  if (node.srcObject !== remoteStream) {
                    node.srcObject = remoteStream;
                  }
                  node.onloadedmetadata = () => {
                    node.play().catch(() => {});
                  };
                }}
              />
            ) : (
              <div className="placeholder">
                <p>Chưa có remote stream</p>
              </div>
            )}
          </div>
          <p className="note">
            Dùng chung phòng để nhận audio/video từ người khác.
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
        <p>Phiên bản nội bộ - Không lưu dữ liệu - Không dùng dịch vụ bên thứ ba</p>
      </footer>
    </div>
  );
}

export default App;
