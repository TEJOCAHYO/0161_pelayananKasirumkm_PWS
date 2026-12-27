import { DataTypes } from 'sequelize';
import sequelize from '../../config/sequelize.js';

export default sequelize.define('Pengguna', {
    nama: { type: DataTypes.STRING(100), allowNull: false },
    username: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    password_hash: { type: DataTypes.TEXT, allowNull: false },
    peran: { type: DataTypes.STRING(20), allowNull: false },
    aktif: { type: DataTypes.BOOLEAN, defaultValue: true }
}, { tableName: 'pengguna', underscored: true });
