
require("dotenv").config();

const bcrypt = require("bcryptjs");
const pool = require("./config/database");

async function seedOwner() {
    const nama = process.env.OWNER_NAME;
    const username = process.env.OWNER_USERNAME;
    const password = process.env.OWNER_PASSWORD;

    if (!nama || !username || !password) {
        throw new Error(
            "OWNER_NAME, OWNER_USERNAME, dan OWNER_PASSWORD wajib diisi di .env"
        );
    }

    if (password.length < 8) {
        throw new Error("Password pemilik minimal 8 karakter");
    }

    try {
        const existing = await pool.query(
            "SELECT id FROM pengguna WHERE username = $1",
            [username]
        );

        if (existing.rows.length > 0) {
            console.log("Username pemilik sudah terdaftar.");
            return;
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO pengguna
                (nama, username, password_hash, peran)
             VALUES ($1, $2, $3, 'PEMILIK')
             RETURNING id, nama, username, peran`,
            [nama, username, passwordHash]
        );

        console.log("Akun pemilik berhasil dibuat:");
        console.table(result.rows);
    } finally {
        await pool.end();
    }
}

seedOwner().catch(async (error) => {
    console.error("Gagal membuat akun pemilik:", error.message);
    await pool.end();
    process.exit(1);
});
