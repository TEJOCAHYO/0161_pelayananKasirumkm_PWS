import { DataTypes } from 'sequelize';
import sequelize from '../../config/sequelize.js';

export default sequelize.define('Menu', {
    kategori_id: DataTypes.BIGINT,
    nama_menu: { type: DataTypes.STRING(150), allowNull: false },
    deskripsi: DataTypes.TEXT,
    harga: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    harga_modal: DataTypes.DECIMAL(14, 2),
    stok: { type: DataTypes.INTEGER, defaultValue: 0 },
    foto_path: DataTypes.TEXT,
    tersedia: { type: DataTypes.BOOLEAN, defaultValue: true },
    aktif: { type: DataTypes.BOOLEAN, defaultValue: true }
}, { tableName: 'menu', underscored: true });
