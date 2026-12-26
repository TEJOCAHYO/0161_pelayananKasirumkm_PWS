
CREATE TABLE IF NOT EXISTS pengguna (
    id BIGSERIAL PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    peran VARCHAR(20) NOT NULL
        CHECK (peran IN ('PEMILIK', 'KASIR')),
    aktif BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profil_warung (
    id BIGSERIAL PRIMARY KEY,
    nama_warung VARCHAR(150) NOT NULL,
    alamat TEXT,
    nomor_telepon VARCHAR(30),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kategori_menu (
    id BIGSERIAL PRIMARY KEY,
    nama_kategori VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS menu (
    id BIGSERIAL PRIMARY KEY,
    kategori_id BIGINT REFERENCES kategori_menu(id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    nama_menu VARCHAR(150) NOT NULL,
    deskripsi TEXT,
    harga NUMERIC(14, 2) NOT NULL DEFAULT 0
        CHECK (harga >= 0),
    stok INTEGER NOT NULL DEFAULT 0
        CHECK (stok >= 0),
    foto_path TEXT,
    tersedia BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales_transactions (
    id BIGSERIAL PRIMARY KEY,
    kode_transaksi VARCHAR(50) NOT NULL UNIQUE,
    pengguna_id BIGINT REFERENCES pengguna(id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    tanggal TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    total NUMERIC(14, 2) NOT NULL DEFAULT 0
        CHECK (total >= 0),
    jumlah_bayar NUMERIC(14, 2) NOT NULL DEFAULT 0
        CHECK (jumlah_bayar >= 0),
    kembalian NUMERIC(14, 2) NOT NULL DEFAULT 0,
    metode_pembayaran VARCHAR(30),
    status VARCHAR(30) NOT NULL DEFAULT 'SELESAI',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS detail_transaksi (
    id BIGSERIAL PRIMARY KEY,
    transaksi_id BIGINT NOT NULL
        REFERENCES sales_transactions(id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    menu_id BIGINT REFERENCES menu(id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    nama_menu VARCHAR(150) NOT NULL,
    harga NUMERIC(14, 2) NOT NULL,
    jumlah INTEGER NOT NULL CHECK (jumlah > 0),
    subtotal NUMERIC(14, 2) NOT NULL
);

CREATE TABLE IF NOT EXISTS kategori_pengeluaran (
    id BIGSERIAL PRIMARY KEY,
    nama_kategori VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pengeluaran (
    id BIGSERIAL PRIMARY KEY,
    kategori_id BIGINT REFERENCES kategori_pengeluaran(id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    pengguna_id BIGINT REFERENCES pengguna(id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    keterangan TEXT NOT NULL,
    jumlah NUMERIC(14, 2) NOT NULL CHECK (jumlah >= 0),
    tanggal TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tutup_kas (
    id BIGSERIAL PRIMARY KEY,
    pengguna_id BIGINT REFERENCES pengguna(id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    tanggal DATE NOT NULL,
    saldo_awal NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_penjualan NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_pengeluaran NUMERIC(14, 2) NOT NULL DEFAULT 0,
    saldo_akhir NUMERIC(14, 2) NOT NULL DEFAULT 0,
    catatan TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS log_aktivitas (
    id BIGSERIAL PRIMARY KEY,
    pengguna_id BIGINT REFERENCES pengguna(id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    aktivitas TEXT NOT NULL,
    waktu TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    id BIGSERIAL PRIMARY KEY,
    pengguna_id BIGINT NOT NULL
        REFERENCES pengguna(id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_menu_kategori
    ON menu(kategori_id);

CREATE INDEX IF NOT EXISTS idx_transaksi_tanggal
    ON sales_transactions(tanggal);

CREATE INDEX IF NOT EXISTS idx_detail_transaksi_transaksi
    ON detail_transaksi(transaksi_id);

CREATE INDEX IF NOT EXISTS idx_pengeluaran_tanggal
    ON pengeluaran(tanggal);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_pengguna
    ON refresh_tokens(pengguna_id);
