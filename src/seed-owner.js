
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
