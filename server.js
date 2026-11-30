import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(root, "public");
const db = new DatabaseSync(path.join(root, "database", "giri_mekar.sqlite"));

db.exec(fs.readFileSync(path.join(root, "database", "schema.sql"), "utf8"));
db.exec("PRAGMA foreign_keys = ON");

const petaniSeed = [
  ["GM-2401", "Asep Supriatna", "Kp. Ciparay, Giri Mekar", 1.25],
  ["GM-2402", "Neni Kartika", "Kp. Sukamaju, Giri Mekar", 0.8],
  ["GM-2403", "Dedi Kurniawan", "Kp. Cigentur, Giri Mekar", 2.1],
  ["GM-2404", "Lilis Suryani", "Kp. Pasirhuni, Giri Mekar", 1.5],
  ["GM-2405", "Ujang Rohman", "Kp. Mekarsari, Giri Mekar", 0.65],
];

const panenSeed = [
  [0, 1, 2026, 42],
  [1, 1, 2026, 28],
  [2, 2, 2026, 70],
  [3, 3, 2026, 55],
  [4, 3, 2026, 24],
  [0, 4, 2026, 63],
  [2, 4, 2026, 88],
  [1, 5, 2026, 74],
  [3, 5, 2026, 91],
  [4, 6, 2026, 36],
  [0, 6, 2026, 58],
  [2, 8, 2026, 40],
  [1, 10, 2026, 82],
  [3, 10, 2026, 96],
  [2, 11, 2026, 120],
  [0, 11, 2026, 77],
  [4, 12, 2026, 33],
  [1, 12, 2026, 49],
];

function seed() {
  const existing = db.prepare("SELECT COUNT(*) AS n FROM petani").get();
  if (Number(existing.n) > 0) return;
  const addPetani = db.prepare(
    "INSERT INTO petani (nik, nama, alamat, luas) VALUES (?, ?, ?, ?)"
  );
  const addPanen = db.prepare(
    "INSERT INTO panen (petani_id, bulan, tahun, jumlah_kg) VALUES (?, ?, ?, ?)"
  );
  db.exec("BEGIN");
  try {
    const ids = petaniSeed.map((row) => Number(addPetani.run(...row).lastInsertRowid));
    for (const [index, bulan, tahun, kg] of panenSeed) {
      addPanen.run(ids[index], bulan, tahun, kg);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

seed();

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
};

function send(res, code, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(Object.assign(new Error("too-large"), { status: 413 }));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("json"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function cleanText(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

function parseLuas(value) {
  let text = String(value ?? "").trim();
  if (!text) return Number.NaN;
  if (text.includes(",")) text = text.replaceAll(".", "").replace(",", ".");
  return Number(text);
}

function validatePetani(body, ignoreId = 0) {
  const nama = cleanText(body.nama, 80);
  const nik = cleanText(body.nik, 32);
  const alamat = cleanText(body.alamat, 160);
  const luas = parseLuas(body.luas);
  if (!nama) return { error: "Nama petani tidak boleh kosong." };
  if (!nik) return { error: "ID petani tidak boleh kosong." };
  if (!Number.isFinite(luas) || luas < 0) {
    return { error: "Luas lahan harus berupa angka, misalnya 1,25." };
  }
  const taken = db
    .prepare("SELECT id FROM petani WHERE nik = ? AND id != ?")
    .get(nik, ignoreId);
  if (taken) return { error: "ID petani sudah terdaftar." };
  return { value: { nama, nik, alamat, luas } };
}

function listPetani(q) {
  if (!q) {
    return db
      .prepare("SELECT id, nik, nama, alamat, luas FROM petani ORDER BY id ASC")
      .all();
  }
  const safe = q.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  return db
    .prepare(
      `SELECT id, nik, nama, alamat, luas
       FROM petani
       WHERE nama LIKE ? ESCAPE '\\'
       ORDER BY id ASC`
    )
    .all(`%${safe}%`);
}

function listPanen() {
  return db
    .prepare(
      `SELECT panen.id, panen.petani_id, petani.nama, panen.bulan, panen.tahun, panen.jumlah_kg
       FROM panen
       JOIN petani ON petani.id = panen.petani_id
       ORDER BY panen.tahun DESC, panen.bulan DESC, panen.id DESC`
    )
    .all();
}

function serveStatic(res, pathname) {
  const rel = pathname === "/" ? "/index.html" : pathname;
  const file = path.resolve(publicDir, `.${rel}`);
  const rootWithSep = publicDir.endsWith(path.sep) ? publicDir : publicDir + path.sep;
  if (file !== publicDir && !file.startsWith(rootWithSep)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const type = mime[path.extname(file).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const pathname = decodeURIComponent(url.pathname);
  try {
    if (pathname === "/api/petani" && req.method === "GET") {
      return send(res, 200, { ok: true, petani: listPetani(url.searchParams.get("q")?.trim() || "") });
    }
    if (pathname === "/api/petani" && req.method === "POST") {
      const parsed = validatePetani(await readJson(req));
      if (parsed.error) return send(res, 400, { ok: false, pesan: parsed.error });
      const { nama, nik, alamat, luas } = parsed.value;
      const info = db
        .prepare("INSERT INTO petani (nik, nama, alamat, luas) VALUES (?, ?, ?, ?)")
        .run(nik, nama, alamat, luas);
      return send(res, 201, {
        ok: true,
        pesan: "Data petani berhasil ditambahkan.",
        id: Number(info.lastInsertRowid),
      });
    }
    const petaniId = pathname.match(/^\/api\/petani\/(\d+)$/);
    if (petaniId && req.method === "PUT") {
      const id = Number(petaniId[1]);
      const current = db.prepare("SELECT id FROM petani WHERE id = ?").get(id);
      if (!current) return send(res, 404, { ok: false, pesan: "Data petani tidak ditemukan." });
      const parsed = validatePetani(await readJson(req), id);
      if (parsed.error) return send(res, 400, { ok: false, pesan: parsed.error });
      const { nama, nik, alamat, luas } = parsed.value;
      db.prepare("UPDATE petani SET nik = ?, nama = ?, alamat = ?, luas = ? WHERE id = ?").run(
        nik,
        nama,
        alamat,
        luas,
        id
      );
      return send(res, 200, { ok: true, pesan: "Data petani berhasil diperbarui.", id });
    }
    if (petaniId && req.method === "DELETE") {
      const id = Number(petaniId[1]);
      const info = db.prepare("DELETE FROM petani WHERE id = ?").run(id);
      if (!info.changes) return send(res, 404, { ok: false, pesan: "Data petani tidak ditemukan." });
      return send(res, 200, { ok: true, pesan: "Data petani berhasil dihapus." });
    }
    if (pathname === "/api/panen" && req.method === "GET") {
      return send(res, 200, { ok: true, panen: listPanen() });
    }
    if (pathname === "/api/panen" && req.method === "POST") {
      const body = await readJson(req);
      const petaniIdValue = Number(body.petani_id);
      const bulan = Number(body.bulan);
      const tahun = Number(body.tahun);
      const jumlah = parseLuas(body.jumlah_kg);
      const petani = db.prepare("SELECT id FROM petani WHERE id = ?").get(petaniIdValue);
      if (!petani) return send(res, 400, { ok: false, pesan: "Pilih petani yang sudah terdaftar." });
      if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) {
        return send(res, 400, { ok: false, pesan: "Bulan panen tidak valid." });
      }
      if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) {
        return send(res, 400, { ok: false, pesan: "Tahun panen tidak valid." });
      }
      if (!Number.isFinite(jumlah) || jumlah < 0) {
        return send(res, 400, { ok: false, pesan: "Jumlah panen harus berupa angka." });
      }
      const info = db
        .prepare("INSERT INTO panen (petani_id, bulan, tahun, jumlah_kg) VALUES (?, ?, ?, ?)")
        .run(petaniIdValue, bulan, tahun, jumlah);
      return send(res, 201, {
        ok: true,
        pesan: "Data panen berhasil ditambahkan.",
        id: Number(info.lastInsertRowid),
      });
    }
    if (req.method === "GET" || req.method === "HEAD") return serveStatic(res, pathname);
    res.writeHead(405);
    res.end("Method not allowed");
  } catch (error) {
    const message = String(error?.message || error);
    if (message.includes("UNIQUE")) {
      return send(res, 409, { ok: false, pesan: "ID petani sudah terdaftar." });
    }
    console.error(error);
    if (!res.headersSent) send(res, error.status || 500, { ok: false, pesan: "Database gagal memproses data." });
  }
});

const port = Number(process.env.PORT) || 4173;
server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${port} sudah dipakai. Buka http://127.0.0.1:${port}`);
    process.exit(1);
  }
  throw error;
});
server.listen(port, "127.0.0.1", () => {
  console.log(`Sistem Informasi Petani Kopi Giri Mekar berjalan di http://127.0.0.1:${port}`);
});
