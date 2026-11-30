-- Database Sistem Informasi Petani Kopi Giri Mekar
-- SQLite. Dibuat otomatis oleh server.js saat aplikasi dijalankan.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS petani (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nik TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  alamat TEXT NOT NULL DEFAULT '',
  luas REAL NOT NULL DEFAULT 0 CHECK (luas >= 0),
  dibuat_pada TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS panen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  petani_id INTEGER NOT NULL,
  bulan INTEGER NOT NULL CHECK (bulan BETWEEN 1 AND 12),
  tahun INTEGER NOT NULL CHECK (tahun BETWEEN 2000 AND 2100),
  jumlah_kg REAL NOT NULL CHECK (jumlah_kg >= 0),
  dicatat_pada TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (petani_id) REFERENCES petani(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_petani_nama ON petani(nama);
CREATE INDEX IF NOT EXISTS idx_panen_petani ON panen(petani_id);
