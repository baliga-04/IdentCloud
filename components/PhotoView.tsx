import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookPlus, Columns2, LoaderCircle, ScanLine, ShieldCheck, Upload } from "lucide-react";
import type { Analysis } from "@/lib/contract";
import { catalog, type Cloud } from "@/lib/catalog";
import { statusText as labels } from "@/lib/journal";
import { cropRegion, identifiedGenera, minSide, regionLabel, type Region, type Size } from "@/lib/regions";
import { RegionControls, RegionModes, RegionOverlay } from "./Regions";

const inBrowser = process.env.NEXT_PUBLIC_BROWSER_INFERENCE === "1";
type Sample = { file: File; result: Analysis; strict: boolean; label?: string };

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

async function classify(file: File, original: HTMLImageElement | null, strict: boolean, external: boolean,
  signal: AbortSignal, progress: (message: string) => void): Promise<Analysis> {
  signal.throwIfAborted();
  if (inBrowser) {
    const { analyzeBrowser } = await import("../lib/browser");
    if (original) return analyzeBrowser(original, strict, signal, progress);
    const image = new Image();
    image.src = URL.createObjectURL(file);
    try {
      await image.decode();
      return await analyzeBrowser(image, strict, signal, progress);
    } finally {
      URL.revokeObjectURL(image.src);
    }
  }
  const response = await fetch("/api/analyze", {
    method: "POST", body: file, signal,
    headers: {
      "Content-Type": file.type,
      ...(external ? { "X-IdentCloud-Provider": "roboflow" } : {}),
      ...(!external && strict ? { "X-IdentCloud-Mode": "strict" } : {}),
    },
    cache: "no-store",
  });
  if (response.status === 413) throw new FriendlyError("Foto terlalu besar. Gunakan foto yang lebih kecil.");
  const data = await response.json();
  if (!response.ok) throw new FriendlyError(data.error || "Analisis belum berhasil. Silakan coba lagi.");
  if (!Object.hasOwn(labels, data.status) || !Array.isArray(data.alternatives)) throw new Error();
  return data as Analysis;
}

export default function PhotoView({ photo, reference, roboflow, onPick, onDetail, onCompare, onSave }: {
  photo: File;
  reference?: Cloud;
  roboflow: boolean;
  onPick: () => void;
  onDetail: (cloud: Cloud) => void;
  onCompare: (names: string[], photo: File) => void;
  onSave: (photo: File, analysis: Analysis, area?: string) => void;
}) {
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [approvedPhoto, setApprovedPhoto] = useState<File | null>(null);
  const [strict, setStrict] = useState(false);
  const [size, setSize] = useState<Size>();
  const [regions, setRegions] = useState<Region[]>([]);
  const [active, setActive] = useState(0);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [fullSample, setFullSample] = useState<Sample>();
  const [reviewFull, setReviewFull] = useState(false);
  const ready = !!size;
  const whole = regions.length === 0;
  const externalAvailable = !inBrowser && whole && roboflow;
  const useRoboflow = externalAvailable && approvedPhoto === photo;
  const sample = reviewFull ? fullSample : samples[active];
  const result = sample?.result;
  const showRegions = !whole && !reviewFull;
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
    } else if (Math.min(w, h) < minSide) {
      setError("Pilih foto minimal 96 piksel per sisi.");
    } else {
      setSize({ width: w, height: h });
    }
  }

  async function analyze() {
    if (request.current || !size || !preview.current) return;
    const controller = new AbortController();
    request.current = controller;
    const completed: Sample[] = [];
    const image = preview.current;
    const { signal } = controller;
    const count = whole ? 1 : regions.length;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    setBusy(true);
    setError("");
    try {
      for (let index = 0; index < count; index++) {
        const region = regions[index];
        const prefix = whole ? "" : `Area ${index + 1} dari ${count} · `;
        const report = (message: string) => { if (!signal.aborted) setProgress(prefix + message); };
        timeout = setTimeout(() => controller.abort("timeout"), inBrowser ? 300_000 : 35_000);
        setActive(index);
        report(inBrowser ? "Menyiapkan analisis…" : "Menganalisis foto…");
        const file = region ? await cropRegion(image, region, index) : photo;
        const analysis = await classify(file, whole ? image : null, strict, useRoboflow, signal, report);
        clearTimeout(timeout);
        signal.throwIfAborted();
        if (region && analysis.mode === "demo") {
          throw new FriendlyError("Analisis area memerlukan model IdentCloud. Mode demo hanya menyediakan contoh untuk foto utuh.");
        }
        completed.push({ file, result: analysis, strict, label: region && regionLabel(size, region, index) });
      }
    } catch (e) {
      const reason = signal.reason === "cancel" ? "Analisis dibatalkan."
        : signal.aborted ? "Waktu analisis habis. Coba lagi atau pilih foto lain."
        : e instanceof FriendlyError ? e.message : inBrowser
          ? "Model belum dapat dijalankan. Periksa koneksi, tutup tab lain, atau gunakan browser terbaru lalu coba lagi."
          : "Tidak dapat terhubung ke layanan analisis. Periksa koneksi lalu coba lagi.";
      setError(reason + (completed.length ? ` Hanya ${completed.length} dari ${count} area selesai dianalisis.` : ""));
    } finally {
      clearTimeout(timeout);
      request.current = null;
      if (whole && completed[0] && completed[0].result.mode !== "demo") setFullSample(completed[0]);
      setSamples(completed);
      setActive(0);
      setBusy(false);
    }
  }

  const cloud = result?.name && catalog.find((item) => item.name === result.name);
  const alternatives = result?.alternatives?.flatMap((name) => catalog.filter((c) => c.name === name)) ?? [];
  const candidates = [...(cloud ? [cloud.name] : []), ...alternatives.map(c => c.name)];
  const genera = identifiedGenera(samples.map(s => s.result));
  const selection = size && { size, regions, active, onChange: setRegions, onSelect: setActive };
  return (
    <>
      {result && (sample.label || result.status === "identified") && <span className="eyebrow">
        {[sample.label, result.status === "identified" && "Perkiraan genus"].filter(Boolean).join(" · ")}
      </span>}
      <h2 ref={title} tabIndex={-1} id="panel-title" aria-live="polite">
        {result ? (result.status === "identified" && cloud ? cloud.name : labels[result.status]) : "Pratinjau foto"}
      </h2>
      <div ref={body} className="panel-body">
        {sample?.strict && result?.mode === "local" && <p className="fine">Mode ketat · IdentCloud</p>}
        {result?.mode === "demo" && <p className="notice">Mode demo · Contoh hasil saja, foto Anda belum dianalisis.</p>}
        {result?.mode === "roboflow" && <p className="fine"><strong>Analisis via Roboflow</strong> · Layanan eksternal</p>}
        {error && !reviewFull && <p className="notice" role="alert">{error}</p>}
        {size && !result && <RegionModes size={size} regions={regions} busy={busy} onChange={next => {
          setApprovedPhoto(null);
          setError("");
          setActive(0);
          setRegions(next);
        }} />}
        <div hidden={!!error && !ready} className={showRegions ? "region-image" : undefined}
          style={size && showRegions ? { maxWidth: 36 * size.width / size.height + "dvh" } : undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="preview" ref={preview} alt="Foto pilihan Anda"
            onLoad={checkDimensions}
            onError={() => setError("Foto tidak dapat dibaca. Pilih berkas gambar lain.")} />
          {selection && showRegions && <RegionOverlay {...selection}
            regions={result ? regions.slice(0, samples.length) : regions} editing={!result && !busy} busy={busy} />}
        </div>
        {selection && showRegions && !result && !busy && <RegionControls {...selection} />}
        {fullSample && !busy && (!whole || !result || reviewFull) && (
          <button className="link-button" onClick={() => {
            setApprovedPhoto(null);
            setReviewFull(!reviewFull);
          }}>
            {reviewFull ? samples.length ? "Kembali ke hasil area" : "Kembali ke pratinjau"
              : "Lihat hasil foto utuh"}<ArrowRight />
          </button>
        )}
        {!result && !reference && ready && whole && (
          <p className="photo-caption fine">
            <bdi>{photo.name}</bdi>
            <span>{Math.max(1, Math.round(photo.size / 1024)).toLocaleString("id-ID")} KB</span>
          </p>
        )}
        {reference && (!showRegions && result && result.mode !== "demo" && result.name !== reference.name
          ? <div className="notice">Foto katalog ini menunjukkan {reference.name}. {result.status === "uncertain"
              ? "Model belum dapat memastikan genusnya." : "Perkiraan model berbeda dari label foto."}{" "}
              <button className="link-button" onClick={() => onDetail(reference)}>Lihat ciri {reference.name}<ArrowRight /></button>
            </div>
          : <p className="fine">{showRegions ? "Label foto utuh di katalog" : "Contoh dari katalog"} · {reference.name}</p>)}
        {result ? (
          <>
            {showRegions && regions.length > 1 && <div className="region-results">
              <p className="fine">Pilih area untuk melihat hasilnya. Setiap perkiraan berlaku untuk satu bingkai. Model tidak menentukan batas tiap awan.</p>
              <div role="group" aria-label="Hasil per area">
                {samples.map(({result: item}, i) => (
                  <button key={i} aria-pressed={active === i} onClick={() => setActive(i)}>
                    <span><span className="sr-only">Area </span>{i + 1}</span>
                    {item.status === "identified" && item.name ? item.name : labels[item.status]}
                  </button>
                ))}
              </div>
              {genera.length > 1 && <button className="link-button" onClick={() => onCompare(genera, photo)}>
                <Columns2 />Bandingkan {genera.length} perkiraan genus antararea
              </button>}
            </div>}
            <p>{result.message}</p>
            {result.mode !== "demo" && <div className="region-followup">
              <div className="row">
                <button className="chip" onClick={() => onSave(sample.file, result, sample.label)}>
                  <BookPlus />Simpan ke jurnal
                </button>
                {candidates.length > 0 && <button className="chip" onClick={() => onCompare(candidates, sample.file)}>
                  <Columns2 />Bandingkan genus
                </button>}
              </div>
              <p className="fine">Anda bisa mengoreksi genus dan mencatat lokasi di jurnal.</p>
            </div>}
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
              : inBrowser ? "Foto tetap di perangkat Anda. Analisis pertama mengunduh sekitar 110 MB."
              : whole ? "Foto hanya diproses di server IdentCloud tanpa disimpan."
              : "Hanya potongan yang dipilih akan dikirim ke server IdentCloud tanpa disimpan."}</p>
            {!useRoboflow && (
              <label className="provider-choice">
                <input type="checkbox" autoComplete="off" disabled={busy} checked={strict}
                  onChange={event => setStrict(event.target.checked)} />
                <span>Mode ketat
                  <small>Hanya tampilkan satu genus utama bila buktinya kuat. Foto lain akan menampilkan kandidat untuk dibandingkan.</small>
                </span>
              </label>
            )}
            {externalAvailable && (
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
              setReviewFull(false);
              setSamples([]);
              setError("");
              setApprovedPhoto(null);
              setStrict(false);
              body.current?.scrollTo(0,0);
              title.current?.focus();
            }}>Kembali ke foto</button>}
          </>
        ) : busy ? (
          <>
            <p className="region-progress" role="status"><LoaderCircle className="spin" /> {progress}</p>
            <button className="link-button" onClick={() => request.current?.abort("cancel")}>Batalkan</button>
          </>
        ) : (
          <>
            {(!error || ready) && <button className="pill primary" onClick={analyze} disabled={!ready}>
              <ScanLine />{useRoboflow ? "Analisis via Roboflow" : error ? "Coba lagi" : whole ? "Analisis foto"
                : regions.length === 1 ? "Analisis area" : `Analisis ${regions.length} area`}
            </button>}
            <button className="link-button" onClick={onPick}>Ganti foto</button>
          </>
        )}
      </div>
    </>
  );
}
