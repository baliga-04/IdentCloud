import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, LoaderCircle } from "lucide-react";

function stop(stream?: MediaStream) {
  stream?.getTracks().forEach((track) => track.stop());
}

export default function CameraView({ onPhoto, onPick }: {
  onPhoto: (photo: File) => void;
  onPick: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let closed = false;
    const element = video.current!;
    let stream: MediaStream | undefined;

    function endCapture() {
      if (document.hidden) {
        closed = true;
        stop(stream);
        setError("Kamera dihentikan saat Anda berpindah tab. Tutup jendela ini lalu buka kembali kamera.");
      }
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Kamera langsung perlu HTTPS atau localhost dan peramban yang mendukung kamera.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (closed) return stop(stream);
        stream.getVideoTracks()[0].onended = () => {
          stop(stream);
          setError("Sambungan kamera terputus. Silakan buka kamera kembali.");
        };
        element.srcObject = stream;
        await element.play();
      } catch (e) {
        stop(stream);
        if (closed) return;
        setError(e instanceof DOMException && e.name === "NotAllowedError"
          ? "Akses kamera ditolak. Izinkan kamera di pengaturan situs atau pilih foto dari galeri."
          : "Kamera tidak tersedia. Periksa apakah kamera sedang digunakan aplikasi lain.");
      }
    }

    document.addEventListener("visibilitychange", endCapture);
    void start();
    return () => {
      closed = true;
      stop(stream);
      element.srcObject = null;
      document.removeEventListener("visibilitychange", endCapture);
    };
  }, []);

  function capture() {
    const el = video.current;
    if (!el || busy) return;
    if (!el.videoWidth || !el.videoHeight || el.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      stop(el.srcObject as MediaStream);
      setError("Gambar kamera belum tersedia. Silakan buka kembali kamera.");
      return;
    }
    setBusy(true);
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1920 / Math.max(el.videoWidth, el.videoHeight));
    canvas.width = Math.round(el.videoWidth * scale);
    canvas.height = Math.round(el.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Peramban gagal mengambil foto.");
      stop(el.srcObject as MediaStream);
      return;
    }
    try {
      ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (video.current !== el) return;
        if (blob) onPhoto(new File([blob], "kamera.jpg", { type: "image/jpeg" }));
        else setError("Foto gagal dibuat.");
      }, "image/jpeg", 0.94);
    } catch {
      setError("Foto gagal dibuat.");
    } finally {
      stop(el.srcObject as MediaStream);
    }
  }

  return (
    <>
      <h2 id="panel-title">Bidik langit</h2>
      <div className="panel-body">
        <video hidden={!!error} className="preview" ref={video} playsInline muted autoPlay
          onCanPlay={() => setReady(true)} aria-label="Pratinjau kamera" />
        {error ? (
          <p className="notice" role="alert"><CameraOff aria-hidden /> {error}</p>
        ) : ready ? (
          <p>Isi sebagian besar bingkai dengan langit dan hindari sinar matahari langsung.</p>
        ) : <p role="status"><LoaderCircle className="spin" /> Menunggu akses kamera…</p>}
      </div>
      <div className="panel-actions">
        {ready && !error && <button className="pill primary" onClick={capture} disabled={busy}><Camera />Ambil foto</button>}
        <button onClick={onPick} className="link-button">Pilih foto dari perangkat</button>
      </div>
    </>
  );
}
