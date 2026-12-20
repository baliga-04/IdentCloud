import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Expand, GraduationCap, ImagePlus, X } from "lucide-react";
import { catalog } from "@/lib/catalog";
import { pairFor } from "@/lib/practice";
import Dialog from "./Dialog";

const presets = [
  ["Cirrus", "Cirrostratus"],
  ["Cumulonimbus", "Cirrocumulus"],
  ["Cumulus", "Cumulonimbus"],
];

function hint(names: string[]) {
  if (presets[0].every(name => names.includes(name)))
    return "Perhatikan celah di antara serat. Untaian Cirrus tampak terpisah, sedangkan Cirrostratus membentuk selaput yang luas.";
  if (presets[1].every(name => names.includes(name)))
    return "Cari menara besar Cumulonimbus atau pola butiran halus Cirrocumulus. Foto dasar awan saja bisa menyembunyikan bentuk menaranya.";
  if (presets[2].every(name => names.includes(name)))
    return "Periksa puncak awan. Tepi Cumulus membulat dan tegas. Puncak Cumulonimbus dapat tampak berserat atau melebar seperti landasan.";
  return "Perhatikan bentuk tepi awan, pola yang berulang, dan bayangan di bagian bawah. Cocokkan dengan ciri di bawah setiap foto.";
}

function LocalPhoto({ file, onError }: { file: File; onError: () => void }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    ref.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element -- Temporary, local blob URL.
  return <img ref={ref} alt="Foto Anda" onError={onError} />;
}

type Props = {names: string[]; photo?: File; onQuiz?: (pair: string[]) => void};

export default function Compare({ names, photo, onQuiz }: Props) {
  const [pair, setPair] = useState(() => pairFor(names));
  const [file, setFile] = useState(photo);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState<string>();
  const [unsure, setUnsure] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const options = [...new Set([...names, ...catalog.map(c => c.name)])];
  const image = (name: string) => name === "Foto Anda" && file
    ? <LocalPhoto file={file} onError={() => {
      setFile(undefined); setZoom(undefined); setError("Foto tidak terbaca. Pilih foto lain.");
    }} />
    : <Image unoptimized src={"/clouds/"+name.toLowerCase()+".webp"} alt={name} width={720} height={480} />;
  const expand = (name: string) => (
    <button className="compare-image" aria-label={"Perbesar "+name} onClick={() => setZoom(name)}>
      {image(name)}<Expand aria-hidden />
    </button>
  );
  return <>
    <h2 id="compare-title">Bandingkan awan</h2>
    <div className="panel-body compare-body" ref={body}>
      <div className="compare-toolbar">
        <select aria-label="Pasangan contoh" value={presets.findIndex(p => p.join() === pair.join())}
          onChange={event => setPair(presets[Number(event.target.value)])}>
          <option value="-1" disabled>Pasangan pilihan</option>
          {presets.map((p,i) => <option key={i} value={i}>{p.join(" dan ")}</option>)}
        </select>
        <input hidden ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Pilih foto pembanding"
          onChange={event => {
            const next = event.target.files?.[0];
            event.target.value = "";
            if (!next) return;
            if (!next.size || next.size > 8*1024*1024 || !/^image\/(jpeg|png|webp)$/.test(next.type)) {
              setError("Pilih foto JPG, PNG, atau WebP hingga 8 MB.");
              return;
            }
            setError(""); setFile(next);
          }} />
        <button className="link-button" onClick={() => input.current?.click()}><ImagePlus />{file ? "Ganti foto" : "Tambah foto saya"}</button>
        {file && <button className="link-button" onClick={() => { setFile(undefined); setError(""); }}><X />Lepas foto</button>}
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      {file && <div className="compare-user">{expand("Foto Anda")}</div>}
      {names.length > 0 && <p className="fine">Pilihan awal dari {names.join(", ")}. Anda bisa mengganti kedua contoh dari katalog.</p>}
      <p className="compare-hint" role="status">{hint(pair)}</p>
      <div className="compare-columns">
        {pair.map((name,i) => {
          const cloud = catalog.find(c => c.name === name)!;
          return <div key={i}>
            <select aria-label={i ? "Awan kanan" : "Awan kiri"} value={name}
              onChange={event => setPair(pair.map((item,j) => j === i ? event.target.value : item))}>
              {options.map(item => <option key={item} disabled={item === pair[1-i]}>{item}</option>)}
            </select>
            {expand(name)}
            <div className="level">{cloud.level === "Vertikal" ? "Tumbuh vertikal" : "Awan "+cloud.level.toLowerCase()}</div>
            <ul className="features">{cloud.features.map(text => <li key={text}>{text}</li>)}</ul>
          </div>;
        })}
      </div>
      {unsure && <p role="status" className="compare-hint">Biarkan identifikasi terbuka. Coba foto dengan bidang pandang lebih luas, atau simpan hasilnya di jurnal tanpa memilih genus.</p>}
    </div>
    <div className="panel-actions">
      <button className="link-button" aria-expanded={unsure} onClick={() => {
        setUnsure(!unsure);
        if (!unsure) requestAnimationFrame(() => body.current?.scrollTo(0,body.current.scrollHeight));
      }}>Belum yakin</button>
      {onQuiz && <button className="pill primary" onClick={() => onQuiz(pair)}><GraduationCap />Mulai kuis</button>}
    </div>
    {zoom && <Dialog title="zoom-title" variant="zoom" close={() => setZoom(undefined)}>
      <h2 id="zoom-title">{zoom}</h2>
      <div className="panel-body">{image(zoom)}</div>
    </Dialog>}
  </>;
}
