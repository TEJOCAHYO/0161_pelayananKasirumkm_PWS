import { DataTypes } from 'sequelize';
import sequelize from '../../config/sequelize.js';

export default sequelize.define('KategoriMenu', {
    nama_kategori: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    deskripsi: DataTypes.TEXT,
    aktif: { type: DataTypes.BOOLEAN, defaultValue: true }
}, { tableName: 'kategori_menu', underscored: true });
