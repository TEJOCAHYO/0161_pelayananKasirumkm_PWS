import sequelize from './config/sequelize.js';

try {
    const [rows] = await sequelize.query('SELECT nama_menu FROM menu');
    console.log('Berhasil terhubung:', rows);
} catch (error) {
    console.error('Gagal:', error.message);
} finally {
    await sequelize.close();
}
