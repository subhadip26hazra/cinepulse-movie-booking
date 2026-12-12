const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// Protect all admin routes
router.use(authenticateToken, requireAdmin);

// ---------- Dashboard Overview Stats ----------
router.get('/stats', async (req, res) => {
  try {
    const [[counts]] = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM users) AS total_users,
        (SELECT COUNT(*) FROM users WHERE status = 'ACTIVE') AS active_users,
        (SELECT COUNT(*) FROM users WHERE status = 'BLOCKED') AS blocked_users,
        (SELECT COUNT(*) FROM movies) AS total_movies,
        (SELECT COUNT(*) FROM bookings WHERE booking_status = 'CONFIRMED') AS confirmed_bookings,
        (SELECT IFNULL(SUM(amount_paid), 0) FROM bookings WHERE payment_status = 'PAID') AS total_revenue
    `);
    res.json({ stats: counts });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load admin stats.' });
  }
});

// ---------- USER CRUD + STATUS ----------
// GET /api/admin/users
router.get('/users', async (req, res) => {
  try {
    const [users] = await pool.query(`
      SELECT
        u.id, u.name, u.email, u.role, u.status, u.created_at,
        COUNT(DISTINCT b.id) AS bookings_count,
        COUNT(DISTINCT r.id) AS reviews_count
      FROM users u
      LEFT JOIN bookings b ON u.id = b.user_id
      LEFT JOIN reviews r ON u.id = r.user_id
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `);
    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

// POST /api/admin/users (Create User)
router.post('/users', async (req, res) => {
  const { name, email, password, role = 'user', status = 'ACTIVE' } = req.body;
  if (!name || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Name, email, and password (min 6 chars) are required.' });
  }
  try {
    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?)',
      [name.trim(), email.trim().toLowerCase(), hash, role === 'admin' ? 'admin' : 'user', status === 'BLOCKED' ? 'BLOCKED' : 'ACTIVE']
    );
    res.status(201).json({ message: 'User created.', id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email already exists.' });
    }
    res.status(500).json({ error: 'Failed to create user.' });
  }
});

// PUT /api/admin/users/:id (Update User name, role, status)
router.put('/users/:id', async (req, res) => {
  const { id } = req.params;
  const { name, role, status } = req.body;

  if (Number(id) === req.user.id && status === 'BLOCKED') {
    return res.status(400).json({ error: 'You cannot block your own admin account.' });
  }

  try {
    await pool.query(
      'UPDATE users SET name = ?, role = ?, status = ? WHERE id = ?',
      [name.trim(), role === 'admin' ? 'admin' : 'user', status === 'BLOCKED' ? 'BLOCKED' : 'ACTIVE', id]
    );
    res.json({ message: 'User updated successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

// DELETE /api/admin/users/:id (Delete User)
router.delete('/users/:id', async (req, res) => {
  const { id } = req.params;
  if (Number(id) === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own admin account.' });
  }
  try {
    await pool.query('DELETE FROM users WHERE id = ?', [id]);
    res.json({ message: 'User deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete user.' });
  }
});

// ---------- MOVIE CRUD ----------
// POST /api/admin/movies (Create Bollywood Movie + initial Showtime)
router.post('/movies', async (req, res) => {
  const {
    title,
    cast_info = '',
    genre,
    duration_mins,
    release_year,
    synopsis,
    storyline = '',
    script_excerpt = '',
    thumbnail_url = '/images/jawan.svg',
    youtube_trailer_url,
    ticket_price = 280
  } = req.body;

  if (!title || !genre || !duration_mins || !release_year || !synopsis || !youtube_trailer_url) {
    return res.status(400).json({ error: 'All movie fields are required.' });
  }

  try {
    const [result] = await pool.query(
      `INSERT INTO movies (title, cast_info, genre, duration_mins, release_year, synopsis, storyline, script_excerpt, thumbnail_url, youtube_trailer_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [title.trim(), cast_info.trim(), genre.trim(), Number(duration_mins), Number(release_year), synopsis.trim(), (storyline || synopsis).trim(), (script_excerpt || 'Script excerpt coming soon.').trim(), thumbnail_url.trim(), youtube_trailer_url.trim()]
    );

    // Automatically add an upcoming showtime so users can book immediately
    await pool.query(
      `INSERT INTO showtimes (movie_id, hall_id, screen_name, show_time, total_seats, available_seats, ticket_price)
       VALUES (?, 1, 'Screen 1 - IMAX', DATE_ADD(NOW(), INTERVAL 3 HOUR), 32, 32, ?)`,
      [result.insertId, Number(ticket_price)]
    );

    res.status(201).json({ message: 'Bollywood movie added with showtime!', id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add movie.' });
  }
});

// PUT /api/admin/movies/:id (Update Movie)
router.put('/movies/:id', async (req, res) => {
  const { id } = req.params;
  const { title, cast_info, genre, duration_mins, release_year, synopsis, storyline, script_excerpt, thumbnail_url, youtube_trailer_url } = req.body;

  try {
    await pool.query(
      `UPDATE movies
       SET title = ?, cast_info = ?, genre = ?, duration_mins = ?, release_year = ?, synopsis = ?, storyline = ?, script_excerpt = ?, thumbnail_url = ?, youtube_trailer_url = ?
       WHERE id = ?`,
      [title, cast_info || '', genre, Number(duration_mins), Number(release_year), synopsis, storyline || synopsis, script_excerpt || '', thumbnail_url, youtube_trailer_url, id]
    );
    res.json({ message: 'Movie updated.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update movie.' });
  }
});

// DELETE /api/admin/movies/:id (Delete Movie)
router.delete('/movies/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM movies WHERE id = ?', [req.params.id]);
    res.json({ message: 'Movie deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete movie.' });
  }
});

// ---------- BOOKINGS STATUS CHECK & MANAGEMENT ----------
// GET /api/admin/bookings
router.get('/bookings', async (req, res) => {
  try {
    const [bookings] = await pool.query(`
      SELECT b.*, u.name AS user_name, u.email AS user_email,
             s.screen_name, s.show_time, m.title AS movie_title
      FROM bookings b
      JOIN users u ON b.user_id = u.id
      JOIN showtimes s ON b.showtime_id = s.id
      JOIN movies m ON s.movie_id = m.id
      ORDER BY b.booked_at DESC
    `);
    res.json({ bookings });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load all bookings.' });
  }
});

// DELETE /api/admin/bookings/:id (Cancel/Delete booking & free seat)
router.delete('/bookings/:id', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT id, showtime_id FROM bookings WHERE id = ? FOR UPDATE', [req.params.id]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Booking not found.' });
    }
    await conn.query('DELETE FROM bookings WHERE id = ?', [req.params.id]);
    await conn.query('UPDATE showtimes SET available_seats = available_seats + 1 WHERE id = ?', [rows[0].showtime_id]);
    await conn.commit();
    res.json({ message: 'Booking cancelled and seat freed.' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: 'Failed to cancel booking.' });
  } finally {
    conn.release();
  }
});

module.exports = router;
