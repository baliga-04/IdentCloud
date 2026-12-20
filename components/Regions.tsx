import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { Crop, Grid2X2, Image as Photo, RotateCcw } from "lucide-react";
import { centerRegion, fitRegion, minSide, regionLabel, suggestRegions, type Region, type Size } from "@/lib/regions";

type Selection = {
  size: Size;
  regions: Region[];
  active: number;
  onSelect: (index: number) => void;
  onChange: (regions: Region[]) => void;
};

export function RegionModes({ size, regions, onChange, busy }: Pick<Selection, "size" | "regions" | "onChange"> & { busy: boolean }) {
  const suggestions = suggestRegions(size);
  const smallest = size.width === minSide && size.height === minSide;
  return <div>
    <div className="region-modes" role="group" aria-label="Bagian foto yang dianalisis">
      <button aria-pressed={!regions.length} disabled={busy} onClick={() => regions.length && onChange([])}>
        <Photo />Foto utuh
      </button>
      <button aria-pressed={regions.length === 1} disabled={busy || smallest}
        onClick={() => regions.length !== 1 && onChange([centerRegion(size)])}>
        <Crop />Pilih area
      </button>
      <button aria-pressed={regions.length > 1} disabled={busy || !suggestions.length}
        onClick={() => regions.length < 2 && onChange(suggestions)}>
        <Grid2X2 />Multi-awan
      </button>
    </div>
    {!suggestions.length && <p className="fine">Setiap area perlu minimal 96 × 96 piksel. Pilih foto yang lebih besar untuk mencoba Multi-awan.</p>}
  </div>;
}

type Drag = {
  id: number;
  index: number;
  origin: Region;
  x: number;
  y: number;
  mode: "move" | "size" | "draw";
};

export function RegionOverlay({ size, regions, active, onSelect, onChange, editing, busy }: Selection & {
  editing: boolean; busy: boolean;
}) {
  const drag = useRef<Drag | null>(null);

  function update(index: number, next: Region) {
    onChange(regions.map((region, i) => i === index ? fitRegion(size, next) : region));
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.round((event.clientX - rect.left) * size.width / rect.width),
      y: Math.round((event.clientY - rect.top) * size.height / rect.height),
    };
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!editing || event.button !== 0 || !event.isPrimary) return;
    const target = event.target as HTMLElement;
    const button = target.closest("button");
    const index = button ? Number(button.dataset.index) : active;
    const mode = !button ? "draw" : target.classList.contains("region-handle") ? "size" : "move";
    drag.current = { id: event.pointerId, index, origin: regions[index], ...point(event), mode };
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelect(index);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!editing || !state || state.id !== event.pointerId) return;
    const { origin, index, mode } = state;
    const { x, y } = point(event);
    const dx = x - state.x, dy = y - state.y;
    if (mode === "move") {
      update(index, { ...origin, x: origin.x + dx, y: origin.y + dy });
    } else if (mode === "size") {
      update(index, { ...origin, width: Math.min(size.width - origin.x, origin.width + dx),
        height: Math.min(size.height - origin.y, origin.height + dy) });
    } else {
      const endX = Math.min(size.width, Math.max(0, x)), endY = Math.min(size.height, Math.max(0, y));
      update(index, { x: Math.min(state.x, endX), y: Math.min(state.y, endY),
        width: Math.abs(endX - state.x), height: Math.abs(endY - state.y) });
    }
  }

  function adjust(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!editing) return;
    const dx = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    const dy = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    const r = regions[index];
    const step = Math.max(1, Math.round(Math.min(size.width, size.height) / 50));
    onSelect(index);
    update(index, event.shiftKey
      ? { ...r, width: r.width + dx * step, height: r.height + dy * step }
      : { ...r, x: r.x + dx * step, y: r.y + dy * step });
  }

  return <div className={editing ? "region-overlay editing" : "region-overlay"}
    onPointerDown={start} onPointerMove={move} onLostPointerCapture={event => {
      if (event.target === event.currentTarget && drag.current?.id === event.pointerId) drag.current = null;
    }}>
    {regions.map((r, i) => (
      <button key={i} data-index={i} disabled={busy} aria-pressed={i === active}
        aria-label={regionLabel(size, r, i)} aria-describedby={editing ? "region-help" : undefined}
        onClick={() => onSelect(i)} onKeyDown={event => adjust(event, i)}
        style={{ left: 100 * r.x / size.width + "%", top: 100 * r.y / size.height + "%",
          width: 100 * r.width / size.width + "%", height: 100 * r.height / size.height + "%" }}>
        <span className="region-number">{i + 1}</span>
        {editing && i === active && <span className="region-handle" />}
      </button>
    ))}
  </div>;
}

export function RegionControls({ size, regions, active, onChange, onSelect }: Selection) {
  const current = regions[active];
  const multi = regions.length > 1;
  function change(key: keyof Region, value: number) {
    onChange(regions.map((r, i) => i === active ? fitRegion(size, { ...r, [key]: value }) : r));
  }
  const fields = [
    ["x", "Dari kiri", 0, size.width - current.width],
    ["y", "Dari atas", 0, size.height - current.height],
    ["width", "Lebar", minSide, size.width],
    ["height", "Tinggi", minSide, size.height],
  ] as const;
  return <div className="region-controls">
    <div className="region-tools">
      {multi ? <select aria-label="Bingkai aktif" value={active} onChange={event => onSelect(Number(event.target.value))}>
        {regions.map((r, i) => <option key={i} value={i}>{regionLabel(size, r, i)}</option>)}
      </select> : <strong>{regionLabel(size, current, active)}</strong>}
      <button className="link-button" onClick={() => {
        onChange(multi ? suggestRegions(size) : [centerRegion(size)]);
        onSelect(0);
      }}><RotateCcw />Atur ulang</button>
    </div>
    <p className="fine" id="region-help">Geser bingkai dengan menyeretnya atau memakai tombol panah. Untuk mengubah ukuran, tarik sudut kanan bawah atau tekan Shift + panah.</p>
    <span className="sr-only" role="status">
      Area {active + 1}, dari kiri {current.x}, dari atas {current.y}, lebar {current.width}, tinggi {current.height} piksel.
    </span>
    <details>
      <summary>Atur bingkai · {current.width} × {current.height} piksel</summary>
      <div className="region-fields">
        {fields.map(([key, label, min, max]) => (
          <label key={key}>{label} <span>{current[key]}</span>
            <input type="range" min={min} max={max} value={current[key]} disabled={max === min}
              aria-label={label} aria-valuetext={current[key] + " piksel"}
              onChange={event => change(key, event.target.valueAsNumber)} />
          </label>
        ))}
      </div>
      {regions.length > 2 && <button className="link-button" onClick={() => {
        onChange(regions.filter((_, i) => i !== active));
        onSelect(Math.min(active, regions.length - 2));
      }}>Hapus area {active + 1}</button>}
    </details>
    {multi && <p className="fine">Model memeriksa {regions.length} area satu per satu. Bingkai otomatis bisa diubah dan tidak menunjukkan batas awan.</p>}
  </div>;
}
