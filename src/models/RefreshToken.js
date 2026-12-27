import { DataTypes } from 'sequelize';
import sequelize from '../../config/sequelize.js';

export default sequelize.define('RefreshToken', {
    pengguna_id: { type: DataTypes.BIGINT, allowNull: false },
    token_hash: { type: DataTypes.CHAR(64), allowNull: false },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    revoked_at: DataTypes.DATE
}, { tableName: 'refresh_tokens', underscored: true, updatedAt: false });
