import { test } from "node:test";
import assert from "node:assert/strict";
import {
  captureTime, coordinates, correctionExport, localTime, mapLink, maxEntries,
  personalExport, readJournal, thumbnailFile, writeJournal, type Observation,
} from "../lib/journal";

const observation: Observation = {
  id: "pengamatan-1",
  at: "2026-12-21T09:00:00.000Z",
  location: { lat: -5.3971, lon: 105.2668 },
  notes: "catatan pribadi",
  area: "Bagian kanan",
  thumbnail: "data:image/jpeg;base64,/9j/2Q==",
  analysis: {
    status: "identified", mode: "local", name: "Cumulus",
    alternatives: ["Cumulonimbus"], message: "Cocokkan ciri awan.",
  },
  correction: ["Cirrus", "Stratus"],
};

function storage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, data: string) => items.set(key, data),
    removeItem: (key: string) => items.delete(key),
  };
}

test("lokasi boleh kosong, nol dan desimal Indonesia diterima, koordinat parsial ditolak", () => {
  assert.equal(coordinates("  ", ""), undefined);
  assert.deepEqual(coordinates("0", "0"), { lat: 0, lon: 0 });
  assert.deepEqual(coordinates(" -5,3971", "105.2668 "), observation.location);
  assert.deepEqual(coordinates("-90", "180"), { lat: -90, lon: 180 });
  for (const [lat, lon] of [["0", ""], ["", "1"], ["1", "180.001"], ["-91", "20"], ["0x3", "20"], ["NaN", "0"]]) {
    assert.throws(() => coordinates(lat, lon), /lintang/);
  }
});

test("waktu lokal kembali ke UTC dan tautan peta hanya memuat posisi, waktu dan lapisan", () => {
  assert.equal(captureTime(localTime(new Date(observation.at))), observation.at);
  assert.throws(() => captureTime("2026-02-30T10:10"), /waktu/);
  assert.throws(() => captureTime(""), /waktu/);
  for (const layer of ["cloud", "rain", "wind"] as const) {
    assert.equal(mapLink(observation.location!, "2026-12-21T16:00:00+07:00", layer),
      "https://baliga-04.github.io/website/#lat=-5.3971&lon=105.2668&at=2026-12-21T09%3A00%3A00.000Z&layer=" + layer);
  }
  assert.match(mapLink({ lat: 0.0000003, lon: -1.23456778 }, observation.at, "wind"), /#lat=0&lon=-1.234568&/);
});

test("koreksi tetap terpisah dari hasil awal setelah simpan, ubah dan hapus", () => {
  const store = storage();
  const initial = readJournal(store);
  assert.deepEqual(initial.entries, []);
  const other = { ...observation, id: "pengamatan-2", correction: [] };
  const journal = writeJournal(initial, [observation, other], store);
  assert.deepEqual(readJournal(store).entries, [observation, other]);
  const updated = writeJournal(journal, [{ ...observation, correction: ["Cirrus"] }], store);
  assert.deepEqual(readJournal(store).entries[0].analysis, observation.analysis);
  assert.deepEqual(readJournal(store).entries[0].correction, ["Cirrus"]);
  writeJournal(updated, [], store);
  assert.deepEqual(readJournal(store), initial);
});

test("jurnal lama utuh saat tab lain mengubah data, kuota penuh atau penyimpanan ditolak", () => {
  const store = storage();
  const initial = readJournal(store);
  const journal = writeJournal(initial, [observation], store);
  assert.throws(() => writeJournal(initial, [], store), /tab lain/);
  const many = Array.from({ length: maxEntries + 1 }, (_, i) => ({ ...observation, id: String(i) }));
  assert.throws(() => writeJournal(journal, many, store), /penuh/);
  const large = { ...observation, thumbnail: "data:image/jpeg;base64,/9j/" + "A".repeat(2_400_000) };
  assert.throws(() => writeJournal(journal, [large], store), /penuh/);
  const blocked = () => { throw new Error("QuotaExceededError"); };
  assert.throws(() => writeJournal(journal, [observation], { ...store, setItem: blocked }), /belum tersimpan/);
  assert.throws(() => writeJournal(journal, [], { ...store, removeItem: blocked }), /belum tersimpan/);
  assert.deepEqual(readJournal(store), journal);
});

test("jurnal rusak, identitas ganda dan sumber gambar eksternal tidak dimuat", () => {
  for (const entries of [
    [null], [observation, observation], [{ ...observation, correction: ["lainnya"] }],
    [{ ...observation, thumbnail: "https://example.test/image.jpg" }],
    [{ ...observation, location: { lat: -91, lon: 180 } }], [{ ...observation, analysis: null }],
  ]) {
    assert.throws(() => readJournal({ ...storage(), getItem: () => JSON.stringify(entries) }));
  }
});

test("ekspor pribadi lengkap, ekspor koreksi membatasi kolom dan foto perlu persetujuan", () => {
  const entries: Observation[] = [
    observation, { ...observation, id: "pengamatan-2", correction: [] },
    { ...observation, id: "pengamatan-3", analysis: { ...observation.analysis, mode: "demo" } },
  ];
  assert.deepEqual(personalExport(entries).entries, entries);
  const result = {
    analysis: { status: "identified", mode: "local", name: "Cumulus", alternatives: ["Cumulonimbus"] },
    correction: ["Cirrus", "Stratus"],
  };
  assert.deepEqual(correctionExport(entries).corrections, [result]);
  const another = { ...observation, id: "pengamatan-4" };
  const approved = new Set([observation.id]);
  assert.deepEqual(correctionExport([...entries, another], approved).corrections,
    [{ ...result, thumbnail: observation.thumbnail }, result]);
  assert.deepEqual(correctionExport([another], approved).corrections, [result]);
  assert.equal(thumbnailFile(observation.thumbnail!).type, "image/jpeg");
});
