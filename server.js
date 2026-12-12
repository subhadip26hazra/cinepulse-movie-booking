const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const movieRoutes = require('./routes/movies');
const reviewRoutes = require('./routes/reviews');
const bookingRoutes = require('./routes/bookings');
const adminRoutes = require('./routes/admin');
const hallRoutes = require('./routes/halls');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/movies', movieRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/halls', hallRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', serverTime: new Date().toISOString() });
});

// Ensure default Admin account exists on startup (admin@cinepulse.com / admin123)
async function ensureDefaultAdmin() {
  try {
    const [rows] = await pool.query("SELECT id FROM users WHERE email = 'admin@cinepulse.com'");
    if (rows.length === 0) {
      const hash = await bcrypt.hash('admin123', 10);
      await pool.query(
        "INSERT INTO users (name, email, password_hash, role, status, is_verified) VALUES ('CinePulse Admin', 'admin@cinepulse.com', ?, 'admin', 'ACTIVE', 1)",
        [hash]
      );
      console.log('Default Admin ready -> admin@cinepulse.com / admin123');
    }
  } catch (err) {
    console.warn('Admin seed skipped (ensure schema.sql is imported):', err.message);
  }
}

app.listen(PORT, async () => {
  await ensureDefaultAdmin();
  console.log(`CinePulse server running at http://localhost:${PORT}`);
});
