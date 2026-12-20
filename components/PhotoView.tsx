import { useEffect, useRef, useState } from "react";
import { ArrowRight, LoaderCircle, ScanLine, ShieldCheck, Upload } from "lucide-react";
import type { Analysis } from "@/lib/contract";
import { catalog, type Cloud } from "@/lib/catalog";

const inBrowser = process.env.NEXT_PUBLIC_BROWSER_INFERENCE === "1";
const labels = {
  identified: "Perkiraan genus",
  clear: "Langit cerah",
  contrail: "Kemungkinan jejak kondensasi",
  not_sky: "Langit tidak terlihat jelas",
  blurry: "Foto kurang tajam",
  uncertain: "Hasil belum meyakinkan",
};

export function Features({ cloud }: { cloud: Cloud }) {
  return <ul className="features">{cloud.features.map((text) => <li key={text}>{text}</li>)}</ul>;
}

function Comparisons({ result }: { result: Analysis }) {
  if (result.status !== "identified" && result.status !== "uncertain") return null;
  const [first, second] = [result.name, ...result.alternatives]
    .flatMap(name => catalog.filter(item => item.name === name));
  if (!first || !second) return null;
  const key = [first.name, second.name].sort().join("/");
  const guidance: Record<string, string> = {
    "Cirrostratus/Cirrus": "Serat Cirrus tampak seperti sapuan kuas yang terpisah. Cirrostratus membentuk selaput tipis yang menyambung di area langit yang luas.",
    "Cirrocumulus/Cumulonimbus": "Cumulonimbus menjulang seperti menara dengan dasar gelap. Cirrocumulus berupa deretan butiran kecil, putih, dan hampir tanpa bayangan.",
    "Cumulonimbus/Cumulus": "Perhatikan puncaknya. Pada Cumulus, gumpalannya masih tegas seperti kembang kol. Puncak Cumulonimbus mulai kehilangan tepi yang tegas, dapat berserat atau melebar seperti landasan. Bila puncaknya terpotong, coba foto yang lebih luas.",
  };
  return <div>
    <h3>{first.name} atau {second.name}?</h3>
    {guidance[key] ? <p>{guidance[key]}</p> : [first,second].map(item =>
      <p key={item.name}><strong>{item.name}</strong> · {item.description}</p>)}
  </div>;
}

class FriendlyError extends Error {}

export default function PhotoView({ photo, reference, roboflow, onPick, onDetail }: {
  photo: File;
  reference?: Cloud;
  roboflow: boolean;
  onPick: () => void;
  onDetail: (cloud: Cloud) => void;
}) {
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [approvedPhoto, setApprovedPhoto] = useState<File | null>(null);
  const [strict, setStrict] = useState(false);
  const useRoboflow = roboflow && approvedPhoto === photo;
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<Analysis>();
  const preview = useRef<HTMLImageElement>(null);
  const request = useRef<AbortController | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(photo);
    preview.current!.src = url;
    return () => {
      URL.revokeObjectURL(url);
      request.current?.abort();
    };
  }, [photo]);

  useEffect(() => {
    if (result || error) {
      title.current?.focus();
      body.current?.scrollTo(0, 0);
    }
  }, [result, error]);

  function checkDimensions() {
    const { naturalWidth: w, naturalHeight: h } = preview.current!;
    if (Math.max(w, h) > 8192 || w * h > 25_000_000) {
      setError("Perkecil foto hingga 25 megapiksel dan maksimal 8192 piksel per sisi.");
    } else if (Math.min(w, h) < 96) {
      setError("Pilih foto minimal 96 piksel per sisi.");
    } else {
      setReady(true);
    }
  }

  async function analyze() {
    if (request.current || !ready) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), inBrowser ? 300_000 : 35_000);
    setBusy(true);
    setError("");
    try {
      if (inBrowser) {
        setProgress("Menyiapkan analisis…");
        const { analyzeBrowser } = await import("../lib/browser");
        const result = await analyzeBrowser(preview.current!, strict, controller.signal, setProgress);
        setResult(result);
        return;
      }
      const response = await fetch("/api/analyze", {
        method: "POST", body: photo, signal: controller.signal,
        headers: {
          "Content-Type": photo.type,
          ...(useRoboflow ? { "X-IdentCloud-Provider": "roboflow" } : {}),
          ...(!useRoboflow && strict ? { "X-IdentCloud-Mode": "strict" } : {}),
        },
        cache: "no-store",
      });
      if (response.status === 413) throw new FriendlyError("Foto terlalu besar. Gunakan foto yang lebih kecil.");
      const data = await response.json();
      if (!response.ok) throw new FriendlyError(data.error || "Analisis belum berhasil. Silakan coba lagi.");
      if (!Object.hasOwn(labels, data.status) || !Array.isArray(data.alternatives)) throw new Error();
      setResult(data as Analysis);
    } catch (e) {
      setError(controller.signal.aborted ? "Waktu analisis habis. Coba lagi atau pilih foto lain."
        : e instanceof FriendlyError ? e.message : inBrowser ? "Model belum dapat dijalankan. Periksa koneksi, tutup tab lain, atau gunakan browser terbaru lalu coba lagi." : "Tidak dapat terhubung ke layanan analisis. Periksa koneksi lalu coba lagi.");
    } finally {
      clearTimeout(timeout);
      request.current = null;
      setBusy(false);
    }
  }

  const cloud = result?.name && catalog.find((item) => item.name === result.name);
  const alternatives = result?.alternatives?.flatMap((name) => catalog.filter((c) => c.name === name)) ?? [];
  return (
    <>
      {result?.status === "identified" && <span className="eyebrow">Perkiraan genus</span>}
      <h2 ref={title} tabIndex={-1} id="panel-title" aria-live="polite">
        {result ? (result.status === "identified" && cloud ? cloud.name : labels[result.status]) : "Pratinjau foto"}
      </h2>
      <div ref={body} className="panel-body">
        {strict && result?.mode === "local" && <p className="fine">Mode ketat · IdentCloud</p>}
        {result?.mode === "demo" && <p className="notice">Mode demo · Contoh hasil saja, foto Anda belum dianalisis.</p>}
        {result?.mode === "roboflow" && <p className="fine"><strong>Analisis via Roboflow</strong> · Layanan eksternal</p>}
        {error && <p className="notice" role="alert">{error}</p>}
        {/* Object URLs live only for this preview and must stay in the browser. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="preview" hidden={!!error && !ready} ref={preview} alt="Foto pilihan Anda"
          onLoad={checkDimensions}
          onError={() => setError("Foto tidak dapat dibaca. Pilih berkas gambar lain.")} />
        {!result && !reference && ready && (
          <p className="photo-caption fine">
            <bdi>{photo.name}</bdi>
            <span>{Math.max(1, Math.round(photo.size / 1024)).toLocaleString("id-ID")} KB</span>
          </p>
        )}
        {reference && (result && result.mode !== "demo" && result.name !== reference.name
          ? <div className="notice">Foto katalog ini menunjukkan {reference.name}. {result.status === "uncertain"
              ? "Model belum dapat memastikan genusnya." : "Perkiraan model berbeda dari label foto."}{" "}
              <button className="link-button" onClick={() => onDetail(reference)}>Lihat ciri {reference.name}<ArrowRight /></button>
            </div>
          : <p className="fine">Contoh dari katalog · {reference.name}</p>)}
        {result ? (
          <>
            <p>{result.message}</p>
            {result.status === "uncertain" && (
              <p>Beberapa genus bisa terlihat mirip jika bentuk awan bertumpuk atau terpotong di tepi foto. Bandingkan pola dan ukuran gumpalannya dalam tampilan yang lebih luas.</p>
            )}
            {result.status === "identified" && cloud && (
              <>
                <p>{cloud.description}</p>
                <h3>Ciri yang bisa Anda cocokkan</h3>
                <Features cloud={cloud} />
                <button className="link-button" onClick={() => onDetail(cloud)}>Tentang {cloud.name}<ArrowRight /></button>
              </>
            )}
            {alternatives.length > 0 && (
              <>
                <h3>{result.status === "uncertain" ? "Kandidat untuk dibandingkan" : "Kemungkinan lain"}</h3>
                <div className="row">
                  {alternatives.map((item) => (
                    <button key={item.name} className="chip" onClick={() => onDetail(item)}>{item.name}<ArrowRight /></button>
                  ))}
                </div>
              </>
            )}
            <Comparisons result={result} />
            <p className="fine">Satu foto bisa memuat beberapa genus. Hasil ini tidak menentukan spesies atau ketinggian pasti dan tidak menggantikan peringatan cuaca resmi.</p>
          </>
        ) : ready && (
          <>
            <p className="privacy"><ShieldCheck />{useRoboflow
              ? "Analisis eksternal dipilih untuk foto ini."
              : inBrowser ? "Foto tetap di perangkat Anda. Analisis pertama mengunduh sekitar 110 MB." : "Foto hanya diproses di server IdentCloud tanpa disimpan."}</p>
            {!useRoboflow && (
              <label className="provider-choice">
                <input type="checkbox" autoComplete="off" disabled={busy} checked={strict}
                  onChange={event => setStrict(event.target.checked)} />
                <span>Mode ketat
                  <small>Hanya tampilkan satu genus utama bila buktinya kuat. Foto lain akan menampilkan kandidat untuk dibandingkan.</small>
                </span>
              </label>
            )}
            {roboflow && (
              <label className="provider-choice">
                <input type="checkbox" autoComplete="off" disabled={busy} checked={useRoboflow}
                  onChange={(event) => setApprovedPhoto(event.target.checked ? photo : null)} />
                <span>Saya setuju mengirim salinan foto ini tanpa metadata ke Roboflow untuk dianalisis.
                  <small>Opsional. Kebijakan data Roboflow berlaku. Biarkan kosong untuk analisis lokal.</small>
                </span>
              </label>
            )}
          </>
        )}
      </div>
      <div className="panel-actions">
        {result ? (
          <>
            <button className="pill primary" onClick={onPick}><Upload />Pilih foto lain</button>
            {result.mode !== "demo" && <button className="link-button" onClick={() => {
              setResult(undefined);
              setApprovedPhoto(null);
              setStrict(false);
              body.current?.scrollTo(0,0);
              title.current?.focus();
            }}>Kembali ke foto</button>}
          </>
        ) : busy ? (
          <p role="status"><LoaderCircle className="spin" /> {progress || "Menganalisis foto…"}</p>
        ) : (
          <>
            {(!error || ready) && <button className="pill primary" onClick={analyze} disabled={!ready}>
              <ScanLine />{useRoboflow ? "Analisis via Roboflow" : error ? "Coba lagi" : "Analisis foto"}
            </button>}
            <button className="link-button" onClick={onPick}>Ganti foto</button>
          </>
        )}
      </div>
    </>
  );
}
