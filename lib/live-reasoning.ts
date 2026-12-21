import { catalog } from "./catalog";
import type { CrossCheck, LiveVisual, WeatherData } from "./live-contract";

function unresolved(explanation: string): CrossCheck {
  return { status: "Belum dapat memvalidasi", explanation };
}

function conflict(why: string): CrossCheck {
  return {
    status: "Bertentangan",
    explanation: `${why} Dugaan dari foto masih mungkin keliru. Awan dapat bergerak atau tampak di luar petak prakiraan.`,
  };
}

// Applies only after the provider's time, distance and data checks. Compare
// broad layer patterns without recalculating scores or reordering candidates.
export function crossCheck(visual: LiveVisual, weather: WeatherData): CrossCheck {
  const { total, low, mid, high, precipitation, isDay } = weather;
  const cloud = catalog.find(c => c.name === visual.name);
  if (!cloud || visual.confidence === "tidak cukup") {
    return unresolved("Pola foto belum mengarah ke satu genus. Prakiraan saja tidak dapat memilihnya.");
  }
  if (!isDay) return unresolved("Cahaya malam membatasi perbandingan warna dan bentuk awan di foto.");

  const layers = [low, mid, high];
  if (![total, ...layers].every(n => Number.isFinite(n) && n >= 0 && n <= 100) ||
      !Number.isFinite(precipitation) || precipitation < 0) {
    return unresolved("Nilai prakiraan tidak cukup untuk membandingkan lapisan awan.");
  }
  if (total === 0 && layers.every(n => n === 0) && precipitation === 0) {
    return conflict("Prakiraan tidak menunjukkan awan di semua lapisan.");
  }
  if (total === 0 || !layers.some(n => n > 0)) {
    return unresolved("Data tutupan per lapisan belum selaras dengan kondisi keseluruhan.");
  }

  // A half-covered cell is a descriptive boundary, not a confidence score.
  const broad = layers.filter(n => n >= 50).length;
  if (cloud.name === "Cumulonimbus") {
    if (broad === 3 && precipitation > 0) return {
      status: "Mendukung",
      explanation: "Prakiraan menunjukkan presipitasi dan awan luas dari rendah hingga tinggi. Ini sesuai dengan kemungkinan awan menjulang, tetapi beberapa lapisan terpisah juga bisa memberi pola serupa.",
    };
    return unresolved("Prakiraan ini belum menunjukkan apakah awan tumbuh menjulang. Ketiadaan hujan setempat juga tidak menyingkirkan Cumulonimbus.");
  }
  if (cloud.name === "Nimbostratus") {
    if (mid >= 50 && precipitation > 0) return {
      status: "Mendukung",
      explanation: "Prakiraan memuat lapisan menengah yang luas dan presipitasi. Pola ini sesuai dengan Nimbostratus, tetapi durasi dan sebaran hujan belum diketahui.",
    };
    return unresolved("Data belum menunjukkan gabungan lapisan menengah yang luas dan presipitasi di sekitar lokasi.");
  }

  const level = cloud.level === "Vertikal" ? "Rendah" : cloud.level;
  const coverage = { Rendah: low, Menengah: mid, Tinggi: high }[level];
  if (broad === 1 && coverage >= 50) {
    return {
      status: "Mendukung",
      explanation: `Prakiraan menunjukkan tutupan awan ${level.toLowerCase()} ${coverage.toLocaleString("id-ID")}%. Ketinggiannya sesuai dengan ${cloud.name}, tetapi beberapa genus dapat berada di lapisan ini.`,
    };
  }
  if (level === "Tinggi" && high === 0 && mid === 0 && low >= 50) {
    return conflict("Prakiraan hanya menunjukkan lapisan rendah, sedangkan pola foto mengarah ke awan tinggi.");
  }
  if (level === "Rendah" && high >= 50 && mid === 0 && low === 0) {
    return conflict("Prakiraan hanya menunjukkan lapisan tinggi, sedangkan dugaan dari foto biasanya beralas rendah.");
  }
  if (broad > 1) {
    return unresolved("Beberapa lapisan diprakirakan cukup luas. Dari permukaan, awan rendah dapat menutupi lapisan di atasnya.");
  }
  return unresolved("Tutupan di lapisan yang sesuai belum cukup menonjol dalam prakiraan. Awan setempat dapat luput dari model.");
}
