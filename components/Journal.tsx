"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronDown, Download, ExternalLink, LocateFixed, Trash2 } from "lucide-react";
import { catalog } from "@/lib/catalog";
import type { Analysis } from "@/lib/contract";
import {
  captureTime, coordinates, correctionExport, hasCorrection, localTime, makeThumbnail, mapLink,
  maxEntries, maxNotes, personalExport, readJournal, statusText, thumbnailFile, writeJournal,
  type Layer, type Observation,
} from "@/lib/journal";

type Draft = { photo: File; analysis: Analysis; area?: string };
type Props = {
  draft?: Draft;
  onClose: () => void;
  onCompare: (names: string[], photo?: File) => void;
};
type Screen = "list" | "export" | Observation;

function openJournal() {
  try {
    return readJournal();
  } catch {
    return null;
  }
}

function formattedTime(at: string) {
  return new Date(at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}

function Original({ entry: { analysis, area }, withName = false }: { entry: Observation; withName?: boolean }) {
  const source = analysis.mode === "demo" ? "Demo" : analysis.mode === "roboflow" ? "Roboflow" : "IdentCloud";
  return <div className="journal-result">
    <p className="fine">Hasil awal · {source}{area && " · " + area}</p>
    {withName && <strong>{analysis.name || statusText[analysis.status]}</strong>}
    {!!analysis.alternatives.length && <p className="fine">Kandidat{analysis.name && " lain"} · {analysis.alternatives.join(", ")}</p>}
  </div>;
}

function Editor({ entry, photo, onSave, onCancel }: {
  entry: Observation; photo?: File; onSave: (entry: Observation) => void; onCancel: () => void;
}) {
  const image = useRef<HTMLImageElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const [keepPhoto, setKeepPhoto] = useState(!!entry.thumbnail);
  const [lat, setLat] = useState(entry.location?.lat.toString() ?? "");
  const [lon, setLon] = useState(entry.location?.lon.toString() ?? "");
  const [locating, setLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    image.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function locate() {
    function unavailable() {
      setLocating(false);
      setGpsMessage("Lokasi tidak tersedia. Periksa izin lokasi atau masukkan koordinat secara manual.");
    }
    setLocating(true);
    setGpsMessage("Mencari lokasi perangkat…");
    try {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        setLat(coords.latitude.toFixed(5));
        setLon(coords.longitude.toFixed(5));
        setLocating(false);
        setGpsMessage("Lokasi saat ini terisi. Periksa apakah sesuai dengan tempat pengambilan foto.");
      }, unavailable, { timeout: 10_000 });
    } catch {
      unavailable();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const at = captureTime(String(form.get("at")));
      const location = coordinates(lat, lon);
      let thumbnail = keepPhoto ? entry.thumbnail : undefined;
      if (keepPhoto && photo) {
        try {
          thumbnail = makeThumbnail(image.current!);
        } catch {
          throw new Error("Foto kecil gagal dibuat. Tunggu foto tampil atau simpan tanpa foto.");
        }
      }
      onSave({ ...entry, at, location, thumbnail,
        notes: String(form.get("notes")).trim(), correction: form.getAll("genus").map(String) });
    } catch (err) {
      setError(err instanceof Error && !(err instanceof DOMException)
        ? err.message : "Pengamatan belum tersimpan. Periksa izin penyimpanan peramban.");
      requestAnimationFrame(() => alert.current?.focus());
    }
  }

  return <>
    <form id="journal-editor" autoComplete="off" className="panel-body journal" onSubmit={submit}>
      <div className="journal-overview">
        {(photo || entry.thumbnail) &&
          /* eslint-disable-next-line @next/next/no-img-element */
          <img ref={image} width="144" height="104" alt="Foto pengamatan" src={entry.thumbnail} />}
        <Original entry={entry} withName />
      </div>
      <p className="fine">Jurnal hanya tersimpan di peramban ini. Menghapus data situs juga menghapus jurnal.</p>
      {(photo || entry.thumbnail) &&
        <label className="journal-check">
          <input type="checkbox" checked={keepPhoto} onChange={event => setKeepPhoto(event.target.checked)} />
          Simpan foto kecil tanpa metadata asli
        </label>}
      <label className="journal-field">Waktu pengambilan (waktu perangkat)
        <input name="at" type="datetime-local" required defaultValue={localTime(new Date(entry.at))} />
      </label>
      <label className="journal-field">Catatan (opsional)
        <textarea name="notes" maxLength={maxNotes} rows={2} defaultValue={entry.notes} />
      </label>
      <fieldset>
        <legend>Lokasi (opsional)</legend>
        <p className="fine">Isi kedua koordinat jika ingin melihat lokasi di peta cuaca.</p>
        <div className="journal-location">
          <label className="journal-field">Lintang
            <input type="text" value={lat} disabled={locating} onChange={event => {
              setLat(event.target.value); setGpsMessage("");
            }} />
          </label>
          <label className="journal-field">Bujur
            <input type="text" value={lon} disabled={locating} onChange={event => {
              setLon(event.target.value); setGpsMessage("");
            }} />
          </label>
          <button type="button" className="link-button" disabled={locating} onClick={locate}>
            <LocateFixed />Gunakan lokasi saat ini
          </button>
        </div>
        {gpsMessage && <p className="fine" role="status">{gpsMessage}</p>}
      </fieldset>
      <fieldset>
        <legend>Koreksi genus (opsional)</legend>
        <p className="fine">Pilih satu atau beberapa genus yang Anda lihat. Hasil awal tetap tersimpan.</p>
        <div className="journal-genera">
          {catalog.map(({ name }) => <label key={name} className="journal-check">
            <input type="checkbox" name="genus" value={name} defaultChecked={entry.correction.includes(name)} />
            {name}
          </label>)}
        </div>
      </fieldset>
      {error && <p ref={alert} role="alert" tabIndex={-1} className="notice">{error}</p>}
    </form>
    <div className="panel-actions journal-actions">
      <button className="pill primary" form="journal-editor" disabled={locating} type="submit">
        {photo ? "Simpan pengamatan" : "Simpan perubahan"}
      </button>
      <button className="link-button" onClick={onCancel}>Batal</button>
    </div>
  </>;
}

function MapAccess({ location, at }: { location: NonNullable<Observation["location"]>; at: string }) {
  const [layer, setLayer] = useState<Layer>("cloud");
  return <div className="journal-map">
    <p className="fine">Jika dibuka, peta di baliga-04.github.io menerima koordinat dan waktu pengamatan.</p>
    <div className="journal-tools">
      <label>Lapisan peta
        <select value={layer} onChange={event => setLayer(event.target.value as Layer)}>
          <option value="cloud">Awan</option>
          <option value="rain">Hujan</option>
          <option value="wind">Angin</option>
        </select>
      </label>
      <a className="link-button" target="_blank" rel="noopener noreferrer"
        href={mapLink(location, at, layer)}>Buka peta<ExternalLink /></a>
    </div>
  </div>;
}

function RecordRow({ entry, open, edit, remove, compare }: {
  entry: Observation; open: boolean; edit: () => void; remove: () => void; compare: Props["onCompare"];
}) {
  const { analysis, correction, at, location, notes, thumbnail } = entry;
  const names = [...new Set([...(analysis.name ? [analysis.name] : []), ...correction, ...analysis.alternatives])];
  return <li>
    <details open={open}>
      <summary>
        {thumbnail &&
          /* eslint-disable-next-line @next/next/no-img-element */
          <img width="96" height="72" alt="Foto pengamatan" src={thumbnail} />}
        <span>
          <time dateTime={at}>{formattedTime(at)}</time>
          <strong>{analysis.name || statusText[analysis.status]}</strong>
          {!!correction.length && <span>Koreksi · {correction.join(", ")}</span>}
          {location && <span>{location.lat}, {location.lon}</span>}
        </span>
        <ChevronDown />
      </summary>
      <div className="journal-details">
        <Original entry={entry} />
        <p>{analysis.message}</p>
        {notes && <p className="journal-notes">{notes}</p>}
        {location && <MapAccess location={location} at={at} />}
        <div className="journal-tools">
          <button className="link-button" onClick={edit}>Ubah atau koreksi</button>
          {names.length > 0 && <button className="link-button"
            onClick={() => compare(names, thumbnail ? thumbnailFile(thumbnail) : undefined)}>Bandingkan genus</button>}
          <button className="link-button journal-danger" onClick={remove}><Trash2 />Hapus</button>
        </div>
      </div>
    </details>
  </li>;
}

function download(data: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "identcloud-" + filename + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function Exports({ entries, back }: { entries: Observation[]; back: () => void }) {
  const [approved, setApproved] = useState(new Set<string>());
  const corrections = entries.filter(hasCorrection);
  const photos = corrections.filter(entry => entry.thumbnail);
  return <>
    <div className="panel-body journal">
      <p>Unduhan tersimpan di perangkat Anda. IdentCloud tidak mengunggah berkas ini.</p>
      <section>
        <h3>Jurnal pribadi</h3>
        <p>Untuk Anda sendiri. Berkas berisi {entries.length} pengamatan lengkap dengan waktu, catatan, lokasi dan foto kecil yang Anda simpan.</p>
        <button className="link-button" onClick={() => download(personalExport(entries), "jurnal-pribadi")}>
          <Download />Unduh jurnal pribadi
        </button>
      </section>
      <section>
        <h3>Koreksi sukarela</h3>
        {corrections.length ? <>
          <p>Berkas ini memuat {corrections.length} koreksi beserta hasil dan kandidat awal untuk evaluasi atau pelatihan model. Waktu, lokasi dan catatan tidak disertakan.</p>
          {!!photos.length && <fieldset className="journal-photos">
            <legend>Foto kecil (opsional)</legend>
            <p className="fine">Centang hanya foto yang Anda setujui untuk dibagikan. Perhatikan objek yang bisa menunjukkan lokasi.</p>
            {photos.map(({ id, thumbnail, at, correction }) => <label key={id} className="journal-check">
              <input type="checkbox" name="export-photo" autoComplete="off" checked={approved.has(id)}
                onChange={event => {
                  const next = new Set(approved);
                  if (event.target.checked) next.add(id);
                  else next.delete(id);
                  setApproved(next);
                }} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img width="88" height="66" alt="" src={thumbnail} />
              <span>Sertakan foto {correction.join(", ")} · {formattedTime(at)}</span>
            </label>)}
          </fieldset>}
          <button className="link-button" onClick={() => download(correctionExport(entries, approved), approved.size ? "koreksi-foto" : "koreksi")}>
            <Download />Unduh koreksi {approved.size ? "dengan foto" : "tanpa foto"}
          </button>
        </> : <p>Untuk menyiapkan berkas koreksi, buka pengamatan dan pilih “Ubah atau koreksi”. Hasil demo tidak disertakan.</p>}
      </section>
    </div>
    <div className="panel-actions"><button className="link-button" onClick={back}>Kembali ke jurnal</button></div>
  </>;
}

export default function Journal({ draft, onClose, onCompare }: Props) {
  const [journal, setJournal] = useState(openJournal);
  const [screen, setScreen] = useState<Screen>(() => draft ? {
    id: crypto.getRandomValues(new Uint32Array(4)).join("-"), at: new Date().toISOString(), analysis: draft.analysis, area: draft.area,
    notes: "", correction: [],
  } : "list");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [screen, error]);

  function show(next: Screen, message = "") {
    setScreen(next);
    setStatus(message);
    setError("");
  }

  const title = !journal || screen === "list" ? "Jurnal awan" : screen === "export" ? "Ekspor JSON"
    : journal.entries.some(item => item.id === screen.id) ? "Ubah pengamatan" : "Catat pengamatan";
  const header = <h2 ref={heading} tabIndex={-1} id="journal-title">{title}</h2>;
  if (!journal) return <>
    {header}
    <div className="panel-body">
      <p role="alert" className="notice">Jurnal tidak dapat dibaca. Periksa izin penyimpanan peramban. Data yang ada tetap utuh.</p>
    </div>
    <div className="panel-actions">
      <button className="link-button" onClick={() => setJournal(openJournal())}>Coba lagi</button>
    </div>
  </>;
  const { entries } = journal;
  if (typeof screen === "object") {
    const editing = entries.some(item => item.id === screen.id);
    return <>
      {header}
      <Editor entry={screen} photo={editing ? undefined : draft?.photo}
        onCancel={editing ? () => show("list") : onClose}
        onSave={entry => {
          const next = [entry, ...entries.filter(item => item.id !== entry.id)];
          setJournal(writeJournal(journal, next));
          show("list", editing ? "Perubahan tersimpan." : "Pengamatan tersimpan.");
        }} />
    </>;
  }
  if (screen === "export") return <>{header}<Exports entries={entries} back={() => show("list")} /></>;

  function remove(entry?: Observation) {
    if (!window.confirm((entry ? "Hapus pengamatan ini?" : "Hapus semua pengamatan?") + " Tindakan ini tidak dapat dibatalkan.")) return;
    try {
      setJournal(writeJournal(journal!, entry ? entries.filter(item => item !== entry) : []));
      show("list", entry ? "Pengamatan dihapus." : "Semua pengamatan dihapus.");
    } catch (err) {
      setError(err instanceof Error && !(err instanceof DOMException)
        ? err.message : "Pengamatan belum dihapus. Periksa izin penyimpanan peramban.");
    }
    heading.current?.focus();
  }

  return <>
    {header}
    <div className="panel-body journal">
      {error && <p className="notice" role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      {entries.length ? <>
        <p className="fine">{entries.length} dari {maxEntries} pengamatan di peramban ini. Unduh jurnal sebelum menghapus data situs.</p>
        <ul>{entries.map((entry, index) => <RecordRow key={entry.id} entry={entry}
          open={index === 0} edit={() => show(entry)} remove={() => remove(entry)} compare={onCompare} />)}</ul>
      </> : <>
        <h3>Belum ada pengamatan</h3>
        <p>Simpan hasil analisis foto untuk mulai mencatat awan yang Anda lihat. Jurnal hanya tersedia di peramban ini.</p>
      </>}
    </div>
    <div className="panel-actions journal-actions">
      {entries.length ? <>
        <button className="pill primary" onClick={() => show("export")}><Download />Ekspor JSON</button>
        <button className="link-button journal-danger" onClick={() => remove()}>Hapus semua</button>
      </> : <button className="link-button" onClick={onClose}>Kembali</button>}
    </div>
  </>;
}
