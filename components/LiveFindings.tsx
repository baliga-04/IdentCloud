import { ArrowUpRight } from "lucide-react";
import type { LiveResult, WeatherData } from "@/lib/live-contract";

export function localTime(timestamp: number) {
  return new Date(timestamp).toLocaleString("id-ID", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short",
  });
}

function Forecast({ data }: { data: WeatherData }) {
  return <div className="live-forecast">
    <p>Prakiraan model cuaca berlaku {localTime(data.validAt)}.</p>
    <a className="link-button" href={data.url} target="_blank" rel="noopener noreferrer">
      {data.source}<ArrowUpRight aria-hidden />
    </a>
    {data.warnings.map(text => <p key={text} className="notice">{text}</p>)}
    <details>
      <summary>Rincian prakiraan</summary>
      <dl>
        <dt>Tutupan awan</dt><dd>{data.total}%</dd>
        <dt>Lapisan rendah</dt><dd>{data.low}%</dd>
        <dt>Lapisan menengah</dt><dd>{data.mid}%</dd>
        <dt>Lapisan tinggi</dt><dd>{data.high}%</dd>
        <dt>Presipitasi satu jam</dt><dd>{data.precipitation.toLocaleString("id-ID")} mm</dd>
      </dl>
      <p className="fine">Tutupan tiap lapisan dapat bertumpuk. Presipitasi mencakup satu jam hingga waktu prakiraan.</p>
      <p className="fine">Model GFS mencakup seluruh dunia. Jarak titik prakiraan dari lokasi yang dibulatkan sekitar {data.distanceKm.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km. Resolusi sekitar {data.resolutionKm} km, bergantung pada parameter.</p>
      <p className="fine">Server menerima permintaan pada {localTime(data.receivedAt)}. Prakiraan diambil pada {localTime(data.fetchedAt)}.</p>
    </details>
  </div>;
}

export default function LiveFindings({ result }: { result: LiveResult }) {
  const { visual, weather, check, unavailable } = result;
  if (!visual.name && !visual.alternatives.length) {
    return <p className="notice" role="alert">{visual.message}</p>;
  }

  return <>
    <div className="live-genus">
      <h3>{visual.name || "Beberapa kemungkinan"}</h3>
      <p>Keyakinan visual {visual.confidence}. {visual.message}</p>
      {visual.alternatives.length > 0 && <p>
        <strong>{visual.name ? "Kemungkinan lain" : "Kandidat awan"}</strong> · {visual.alternatives.join(", ")}
      </p>}
    </div>
    <section className="live-check" aria-label="Pemeriksaan meteorologi">
      <span className="eyebrow">Pemeriksaan cuaca</span>
      <h3>{check.status}</h3>
      {unavailable ? <p className="notice">{unavailable}</p> : <p>{check.explanation}</p>}
      {weather && <Forecast data={weather} />}
    </section>
    {visual.features.length > 0 && <div>
      <h3>Ciri yang bisa Anda cocokkan</h3>
      <ul className="features">{visual.features.map(text => <li key={text}>{text}</li>)}</ul>
    </div>}
    <p className="fine">Satu foto bisa memuat beberapa jenis awan. Gunakan hasil ini sebagai perkiraan untuk belajar. Untuk peringatan cuaca, ikuti informasi resmi BMKG.</p>
  </>;
}
