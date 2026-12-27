import sequelize from '../../config/sequelize.js';
import KategoriMenu from './KategoriMenu.js';
import Menu from './Menu.js';

KategoriMenu.hasMany(Menu, { foreignKey: 'kategori_id' });
Menu.belongsTo(KategoriMenu, { foreignKey: 'kategori_id' });

export { sequelize, KategoriMenu, Menu };
