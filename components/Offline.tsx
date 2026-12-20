import { useEffect, useRef, useState } from "react";
import { CircleCheck, Download, HardDrive, LoaderCircle, RefreshCw, Trash2, X } from "lucide-react";
import { inspectOffline, prepareOffline, removeOffline, type OfflineState } from "@/lib/offline";

const mb = (bytes: number) => (bytes / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " MB";

export default function Offline() {
  const [state, setState] = useState<OfflineState>();
  const [busy, setBusy] = useState<"check" | "download" | "remove" | null>("check");
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);

  function check(known?: OfflineState["available"]) {
    const controller = new AbortController();
    pending.current = controller;
    return inspectOffline(controller.signal, known).then(result => {
      if (!controller.signal.aborted) {
        setState(result);
        setError("");
      }
    }).catch(() => {
      setError("Penyimpanan offline tidak tersedia. Buka IdentCloud melalui HTTPS dan izinkan penyimpanan situs di browser ini.");
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(null);
    });
  }

  useEffect(() => {
    void check();
    return () => pending.current?.abort();
  }, []);

  async function run(action: "download" | "remove") {
    if (busy || !state) return;
    const controller = new AbortController();
    pending.current = controller;
    setError("");
    setMessage("");
    setProgress(0);
    setBusy(action);
    try {
      if (action === "remove") {
        await removeOffline();
        setState({ available: state.available, ready: false, hasCache: false });
        setMessage("Paket offline dihapus. Jurnal Anda tetap tersimpan.");
      } else if (state.available) {
        await prepareOffline(state.available, controller.signal, setProgress);
        await check(state.available);
      }
    } catch (cause) {
      if (controller.signal.aborted) setMessage("Unduhan dibatalkan.");
      else if (cause instanceof DOMException && cause.name === "QuotaExceededError")
        setError("Ruang penyimpanan tidak cukup. Kosongkan ruang di perangkat lalu coba lagi.");
      else if (cause instanceof DOMException && cause.name === "InvalidStateError")
        setError("Tab lain sedang mengelola paket offline. Tunggu hingga selesai lalu coba lagi.");
      else setError(action === "remove" ? "Paket belum bisa dihapus. Coba lagi." :
        "Unduhan gagal. Periksa koneksi dan ruang penyimpanan, lalu coba lagi.");
    } finally {
      setBusy(null);
    }
  }

  const pack = state?.available;
  const update = state?.ready && pack && pack.version !== state.saved?.version;
  const downloading = busy === "download";
  const heading = busy === "check" ? "Memeriksa penyimpanan…" : busy === "remove" ? "Menghapus paket…" :
    downloading ? "Menyiapkan paket…" : update ? "Pembaruan tersedia" : state?.ready ? "Siap digunakan offline" :
      state?.hasCache ? "Paket belum lengkap" : "Analisis tanpa internet";
  return (
    <>
      <h2 id="panel-title">Mode offline</h2>
      <div className="panel-body">
        <div>
          <h3>
            {busy ? <LoaderCircle className="spin" /> : state?.ready ? <CircleCheck /> : <HardDrive />}
            <span role="status">{heading}</span>
          </h3>
          {downloading && pack ? (
            <div className="offline-download">
              <progress aria-label="Unduhan paket offline" max={pack.bytes} value={progress} />
              <p className="fine">{mb(progress)} dari {mb(pack.bytes)} · {Math.floor(100 * progress / pack.bytes)}%</p>
              <p>Biarkan jendela ini terbuka hingga unduhan selesai.</p>
            </div>
          ) : !busy && state?.ready && !update ? (
            <p>Anda bisa membuka kembali IdentCloud, melihat katalog, dan menganalisis foto tanpa koneksi di browser ini.</p>
          ) : !busy && pack ? (
            <p>{update ? "Versi lama tetap bisa dipakai sampai pembaruan selesai." :
              "Simpan aplikasi, katalog awan, dan model analisis di browser ini."} Ukuran paket <strong>{mb(pack.bytes)}</strong>.</p>
          ) : !busy && state && <p>Sambungkan perangkat ke internet untuk mengunduh paket.</p>}
        </div>
        {!busy && state?.ready && state.saved && (
          <p className="fine">Tersimpan {mb(state.saved.bytes)}. Menghapus paket tidak menghapus jurnal Anda.</p>
        )}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="notice">{error}</p>}
      </div>
      <div className="panel-actions">
        {downloading && <button className="link-button" onClick={() => pending.current?.abort()}><X />Batalkan unduhan</button>}
        {!busy && pack && (!state?.ready || update) && (
          <button className="pill primary" onClick={() => run("download")}><Download />{update ? "Perbarui paket" : "Unduh paket offline"}</button>
        )}
        {!busy && !pack && !state?.ready && <button className="pill primary" onClick={() => {
          setBusy("check");
          void check();
        }}><RefreshCw />Coba lagi</button>}
        {!busy && state?.hasCache && (
          <button className="link-button" onClick={() => run("remove")}><Trash2 />Hapus paket offline</button>
        )}
      </div>
    </>
  );
}
