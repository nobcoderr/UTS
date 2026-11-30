const bulanNama = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const state = {
  petani: [],
  panen: [],
  editId: 0,
  hapusId: 0,
};

const el = {
  form: document.querySelector("#form-petani"),
  nama: document.querySelector("#namaPetani"),
  nik: document.querySelector("#idPetani"),
  alamat: document.querySelector("#alamatPetani"),
  luas: document.querySelector("#luasLahan"),
  simpan: document.querySelector("#btnSimpan"),
  batal: document.querySelector("#btnBatal"),
  pesan: document.querySelector("#pesan"),
  cari: document.querySelector("#cariNama"),
  tbody: document.querySelector("#isiPetani"),
  panenForm: document.querySelector("#form-panen"),
  panenPetani: document.querySelector("#panenPetani"),
  panenBulan: document.querySelector("#panenBulan"),
  panenTahun: document.querySelector("#panenTahun"),
  panenKg: document.querySelector("#panenKg"),
  pesanPanen: document.querySelector("#pesanPanen"),
  panenBody: document.querySelector("#isiPanen"),
  catatanLahan: document.querySelector("#catatanLahan"),
  catatanPanen: document.querySelector("#catatanPanen"),
  lahan: document.querySelector("#grafikLahan"),
  panen: document.querySelector("#grafikPanen"),
  toast: document.querySelector("#toast"),
  dialog: document.querySelector("#dialogHapus"),
  teksHapus: document.querySelector("#teksHapus"),
  nav: document.querySelector("#menu"),
  toggle: document.querySelector(".nav-toggle"),
  topbar: document.querySelector(".topbar"),
};

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatAngka(value, digit = 2) {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digit,
    maximumFractionDigits: digit,
  }).format(Number(value) || 0);
}

function parseAngka(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return Number.NaN;
  const text = raw.includes(",") ? raw.replaceAll(".", "").replace(",", ".") : raw;
  return Number(text);
}

function tampilkanPesan(node, text, ok) {
  node.textContent = text;
  node.classList.toggle("ok", ok);
  node.classList.toggle("err", !ok);
  if (ok) toast(text);
}

let toastTimer = 0;
function toast(text) {
  el.toast.textContent = text;
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("show"), 2800);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json().catch(() => ({ ok: false, pesan: "Jawaban server tidak terbaca." }));
  if (!response.ok || data.ok === false) {
    throw new Error(data.pesan || "Permintaan gagal.");
  }
  return data;
}

function setInvalid(input, on) {
  input.classList.toggle("invalid", on);
  input.setAttribute("aria-invalid", on ? "true" : "false");
}

function validasiPetani() {
  const nama = el.nama.value.trim();
  const nik = el.nik.value.trim();
  const luas = parseAngka(el.luas.value);
  setInvalid(el.nama, !nama);
  setInvalid(el.nik, !nik);
  setInvalid(el.luas, !Number.isFinite(luas) || luas < 0);
  if (!nama) return "Nama petani tidak boleh kosong.";
  if (!nik) return "ID petani tidak boleh kosong.";
  if (!Number.isFinite(luas) || luas < 0) return "Luas lahan harus berupa angka, misalnya 1,25.";
  return "";
}

function renderPetani(rows, highlightId = 0) {
  const q = el.cari.value.trim().toLowerCase();
  const visible = q ? rows.filter((row) => row.nama.toLowerCase().includes(q)) : rows;
  if (!visible.length) {
    el.tbody.innerHTML = `<tr><td class="empty" colspan="6">Belum ada petani dengan nama itu.</td></tr>`;
    return;
  }
  el.tbody.innerHTML = visible
    .map(
      (row, index) => `<tr class="${row.id === highlightId ? "baru" : ""}">
        <td>${index + 1}</td>
        <td>${esc(row.nik)}</td>
        <td>${esc(row.nama)}</td>
        <td>${esc(row.alamat || "—")}</td>
        <td>${formatAngka(row.luas)} ha</td>
        <td class="aksi">
          <button type="button" data-edit="${row.id}">Ubah</button>
          <button type="button" class="hapus" data-hapus="${row.id}">Hapus</button>
        </td>
      </tr>`
    )
    .join("");
}

function renderPilihan() {
  el.panenPetani.innerHTML = state.petani
    .map((row) => `<option value="${row.id}">${esc(row.nama)}</option>`)
    .join("");
  if (!el.panenBulan.options.length) {
    el.panenBulan.innerHTML = bulanNama
      .map((nama, index) => `<option value="${index + 1}">${nama}</option>`)
      .join("");
    el.panenBulan.value = String(new Date().getMonth() + 1);
  }
}

function renderPanen() {
  if (!state.panen.length) {
    el.panenBody.innerHTML = `<tr><td class="empty" colspan="4">Belum ada data panen.</td></tr>`;
    return;
  }
  el.panenBody.innerHTML = state.panen
    .map(
      (row, index) => `<tr>
        <td>${index + 1}</td>
        <td>${bulanNama[row.bulan - 1]} ${row.tahun}</td>
        <td>${esc(row.nama)}</td>
        <td>${formatAngka(row.jumlah_kg)} kg</td>
      </tr>`
    )
    .join("");
}

function setupCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 640;
  const h = canvas.clientHeight || 280;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = "600 13px Outfit Local, Segoe UI, sans-serif";
  return { ctx, w, h };
}

function drawLahan() {
  const { ctx, w, h } = setupCanvas(el.lahan);
  const rows = state.petani;
  const total = rows.reduce((sum, row) => sum + Number(row.luas), 0);
  el.catatanLahan.textContent = rows.length
    ? `${rows.length} petani · ${formatAngka(total)} hektare`
    : "Belum ada data lahan.";
  if (!rows.length) return;
  const padL = 132;
  const padR = 64;
  const top = 12;
  const rowH = (h - top - 8) / rows.length;
  const max = Math.max(...rows.map((row) => Number(row.luas)), 0.1);
  rows.forEach((row, i) => {
    const y = top + i * rowH;
    const width = ((w - padL - padR) * Number(row.luas)) / max;
    ctx.fillStyle = "#6f5b4c";
    ctx.textAlign = "left";
    ctx.fillText(row.nama.length > 16 ? `${row.nama.slice(0, 15)}…` : row.nama, 8, y + rowH * 0.62);
    ctx.fillStyle = "rgba(31, 107, 64, 0.12)";
    ctx.beginPath();
    ctx.roundRect(padL, y + rowH * 0.22, w - padL - padR, rowH * 0.5, 8);
    ctx.fill();
    ctx.fillStyle = "#1f6b40";
    ctx.beginPath();
    ctx.roundRect(padL, y + rowH * 0.22, Math.max(width, 4), rowH * 0.5, 8);
    ctx.fill();
    ctx.fillStyle = "#24160f";
    ctx.textAlign = "right";
    ctx.fillText(formatAngka(row.luas), w - 8, y + rowH * 0.62);
  });
}

function drawPanen() {
  const { ctx, w, h } = setupCanvas(el.panen);
  const tahun = Number(el.panenTahun.value) || new Date().getFullYear();
  const totals = Array(12).fill(0);
  state.panen.forEach((row) => {
    if (Number(row.tahun) === tahun) totals[row.bulan - 1] += Number(row.jumlah_kg);
  });
  const sum = totals.reduce((a, b) => a + b, 0);
  el.catatanPanen.textContent = sum
    ? `Tahun ${tahun} · ${formatAngka(sum, 0)} kg`
    : `Belum ada panen pada tahun ${tahun}.`;
  const pad = { l: 36, r: 12, t: 16, b: 32 };
  const max = Math.max(...totals, 1);
  const gap = 8;
  const barW = (w - pad.l - pad.r - gap * 11) / 12;
  ctx.strokeStyle = "rgba(36, 22, 15, 0.12)";
  ctx.beginPath();
  ctx.moveTo(pad.l, h - pad.b);
  ctx.lineTo(w - pad.r, h - pad.b);
  ctx.stroke();
  totals.forEach((value, i) => {
    const x = pad.l + i * (barW + gap);
    const barH = ((h - pad.t - pad.b) * value) / max;
    ctx.fillStyle = value ? "#6d4630" : "rgba(109, 70, 48, 0.18)";
    ctx.beginPath();
    ctx.roundRect(x, h - pad.b - barH, barW, Math.max(barH, 3), 7);
    ctx.fill();
    ctx.fillStyle = "#6f5b4c";
    ctx.textAlign = "center";
    ctx.fillText(bulanNama[i], x + barW / 2, h - 10);
  });
}

function draw() {
  drawLahan();
  drawPanen();
}

async function muat() {
  const [petani, panen] = await Promise.all([api("/api/petani"), api("/api/panen")]);
  state.petani = petani.petani;
  state.panen = panen.panen;
  renderPetani(state.petani);
  renderPilihan();
  renderPanen();
  draw();
}

function resetForm() {
  state.editId = 0;
  el.form.reset();
  el.simpan.textContent = "Simpan";
  el.batal.hidden = true;
  [el.nama, el.nik, el.luas].forEach((input) => setInvalid(input, false));
}

el.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const error = validasiPetani();
  if (error) {
    tampilkanPesan(el.pesan, error, false);
    return;
  }
  const payload = {
    nama: el.nama.value.trim(),
    nik: el.nik.value.trim(),
    alamat: el.alamat.value.trim(),
    luas: parseAngka(el.luas.value),
  };
  el.simpan.disabled = true;
  try {
    const editing = state.editId;
    const result = await api(editing ? `/api/petani/${editing}` : "/api/petani", {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify(payload),
    });
    el.cari.value = "";
    await muat();
    if (!editing) {
      const row = [...el.tbody.querySelectorAll("tr")].at(-1);
      row?.classList.add("baru");
      row?.scrollIntoView({ block: "nearest" });
    }
    tampilkanPesan(el.pesan, result.pesan, true);
    resetForm();
  } catch (err) {
    tampilkanPesan(el.pesan, err.message, false);
  } finally {
    el.simpan.disabled = false;
  }
});

el.batal.addEventListener("click", () => {
  resetForm();
  el.pesan.textContent = "";
});

el.cari.addEventListener("input", () => {
  renderPetani(state.petani);
  const q = el.cari.value.trim();
  if (!q) return;
  const params = new URLSearchParams({ q });
  api(`/api/petani?${params}`).then((data) => {
    if (el.cari.value.trim() !== q) return;
    renderPetani(data.petani);
  }).catch((err) => tampilkanPesan(el.pesan, err.message, false));
});

el.tbody.addEventListener("click", (event) => {
  const edit = event.target.closest("[data-edit]");
  const hapus = event.target.closest("[data-hapus]");
  if (edit) {
    const row = state.petani.find((item) => item.id === Number(edit.dataset.edit));
    if (!row) return;
    state.editId = row.id;
    el.nama.value = row.nama;
    el.nik.value = row.nik;
    el.alamat.value = row.alamat;
    el.luas.value = String(row.luas).replace(".", ",");
    el.simpan.textContent = "Perbarui";
    el.batal.hidden = false;
    el.form.scrollIntoView({ behavior: "smooth", block: "center" });
    el.nama.focus();
  }
  if (hapus) {
    const row = state.petani.find((item) => item.id === Number(hapus.dataset.hapus));
    if (!row) return;
    state.hapusId = row.id;
    el.teksHapus.textContent = `${row.nama} (${row.nik}) akan dihapus dari database.`;
    el.dialog.showModal();
  }
});

document.querySelector("#btnHapusYa").addEventListener("click", async () => {
  try {
    const result = await api(`/api/petani/${state.hapusId}`, { method: "DELETE" });
    el.dialog.close();
    if (state.editId === state.hapusId) resetForm();
    await muat();
    tampilkanPesan(el.pesan, result.pesan, true);
  } catch (err) {
    el.dialog.close();
    tampilkanPesan(el.pesan, err.message, false);
  }
});
document.querySelector("#btnHapusBatal").addEventListener("click", () => el.dialog.close());

el.panenForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const jumlah = parseAngka(el.panenKg.value);
  if (!el.panenPetani.value) {
    tampilkanPesan(el.pesanPanen, "Pilih petani terlebih dahulu.", false);
    return;
  }
  if (!Number.isFinite(jumlah) || jumlah < 0) {
    tampilkanPesan(el.pesanPanen, "Jumlah panen harus berupa angka.", false);
    return;
  }
  try {
    const result = await api("/api/panen", {
      method: "POST",
      body: JSON.stringify({
        petani_id: Number(el.panenPetani.value),
        bulan: Number(el.panenBulan.value),
        tahun: Number(el.panenTahun.value),
        jumlah_kg: jumlah,
      }),
    });
    el.panenKg.value = "";
    await muat();
    tampilkanPesan(el.pesanPanen, result.pesan, true);
  } catch (err) {
    tampilkanPesan(el.pesanPanen, err.message, false);
  }
});

el.panenTahun.addEventListener("input", drawPanen);

el.toggle.addEventListener("click", () => {
  const open = el.nav.classList.toggle("is-open");
  el.toggle.setAttribute("aria-expanded", open ? "true" : "false");
});
el.nav.addEventListener("click", (event) => {
  if (event.target.closest("a")) {
    el.nav.classList.remove("is-open");
    el.toggle.setAttribute("aria-expanded", "false");
  }
});

const links = [...el.nav.querySelectorAll("a")];
const sections = links.map((link) => document.querySelector(link.getAttribute("href"))).filter(Boolean);
const spy = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      links.forEach((link) => link.classList.toggle("is-active", link.getAttribute("href") === `#${entry.target.id}`));
    });
  },
  { rootMargin: "-40% 0px -50% 0px" }
);
sections.forEach((section) => spy.observe(section));

addEventListener("scroll", () => {
  el.topbar.classList.toggle("is-solid", scrollY > 24);
}, { passive: true });

const motion = matchMedia("(prefers-reduced-motion: reduce)");
if (!motion.matches && matchMedia("(pointer: fine)").matches) {
  const hero = document.querySelector(".hero");
  hero.addEventListener("pointermove", (event) => {
    const box = hero.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    document.querySelectorAll(".pop").forEach((node) => {
      const depth = Number(node.dataset.depth || 1);
      node.style.transform = `translate3d(${(-x * depth * 26).toFixed(1)}px, ${(-y * depth * 18).toFixed(1)}px, 0)`;
    });
  });
}

new ResizeObserver(() => draw()).observe(el.lahan);

muat().catch(() => {
  tampilkanPesan(
    el.pesan,
    "Database belum tersambung. Jalankan file jalankan.bat, lalu buka http://127.0.0.1:4173",
    false
  );
  el.catatanLahan.textContent = "Database belum tersambung.";
  el.catatanPanen.textContent = "Database belum tersambung.";
});
