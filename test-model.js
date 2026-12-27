import { sequelize, KategoriMenu, Menu } from './src/models/index.js';

const data = await Menu.findAll({ include: KategoriMenu });
data.forEach(m => console.log(m.nama_menu, '-', m.KategoriMenu.nama_kategori));
await sequelize.close();
