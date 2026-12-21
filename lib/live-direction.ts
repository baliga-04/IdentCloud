// Rear camera axis is -Z. W3C Device Orientation, appendix A.1.
export type Aim = "overhead" | "slanted" | "horizon" | "unknown";
export type Reading = { elevation: number; bearing?: number; sampledAt: number };
export const OVERHEAD_DEGREES = 70;
const rad = Math.PI / 180;

export function rearLens(event: Pick<DeviceOrientationEvent, "alpha" | "beta" | "gamma" | "absolute">, sampledAt: number): Reading | undefined {
  const { alpha, beta, gamma, absolute } = event;
  if (beta == null || gamma == null || !Number.isFinite(beta) || !Number.isFinite(gamma) ||
      Math.abs(beta) > 180 || Math.abs(gamma) > 90) return;
  const b = beta * rad, g = gamma * rad;
  const elevation = Math.asin(-Math.cos(b) * Math.cos(g)) / rad;
  // Horizontal projection vanishes at the zenith. A relative alpha is not north.
  if (!absolute || alpha == null || !Number.isFinite(alpha) || alpha < 0 || alpha >= 360 ||
      Math.abs(elevation) >= 85) return { elevation, sampledAt };
  const a = alpha * rad;
  const east = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
  const north = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
  return { elevation, bearing: (Math.atan2(east, north) / rad + 360) % 360, sampledAt };
}

export function freshReading(reading: Reading | undefined, time: number) {
  return reading && time >= reading.sampledAt && time - reading.sampledAt <= 2000 ? reading : undefined;
}

export function aimOf(reading?: Reading): Aim {
  if (!reading) return "unknown";
  if (reading.elevation >= OVERHEAD_DEGREES) return "overhead";
  return reading.elevation < 25 ? "horizon" : "slanted";
}

export function directionText({ elevation, bearing }: Reading) {
  const tilt = Math.round(elevation) + "° dari cakrawala";
  if (bearing === undefined) return tilt;
  const points = ["utara", "timur laut", "timur", "tenggara", "selatan", "barat daya", "barat", "barat laut"];
  return tilt + " · " + points[Math.round(bearing / 45) % 8] + " (" + Math.round(bearing) % 360 + "°)";
}

// A geometric example, never a range measurement or a correction to the GPS fix.
export function distanceExample({ elevation }: Reading) {
  if (elevation < 10 || elevation >= 85) return;
  const ratio = 1 / Math.tan(elevation * rad);
  const km = (height: number) => (height * ratio).toLocaleString("id-ID", {maximumFractionDigits: 1});
  return "Contoh pada sudut ini, jika awan berada 1 km di atas Anda, jarak mendatarnya sekitar " +
    km(1) + " km. Jika tingginya 10 km, jaraknya sekitar " + km(10) + " km. Tinggi sebenarnya belum diketahui.";
}

export function aimWarning(aim: Aim) {
  if (aim === "overhead") return;
  const reason = aim === "unknown" ? "Arah bidik belum diketahui."
    : aim === "horizon" ? "Awan di dekat cakrawala bisa sangat jauh." : "Bidikan miring dapat menangkap awan dari wilayah lain.";
  return reason + " Prakiraan hanya mewakili sekitar pemotret. Bidik awan tepat di atas Anda untuk membandingkannya.";
}
