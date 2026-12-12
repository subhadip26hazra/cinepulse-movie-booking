const express = require('express');
const pool = require('../config/db');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// GET /api/reviews/:movieId?type=movie|trailer
router.get('/:movieId', async (req, res) => {
  const { movieId } = req.params;
  const { type } = req.query;

  try {
    let sql = `
      SELECT r.id, r.movie_id, r.review_type, r.rating, r.comment, r.created_at,
             u.name AS author_name
      FROM reviews r
      JOIN users u ON r.user_id = u.id
      WHERE r.movie_id = ?
    `;
    const params = [movieId];

    if (type === 'movie' || type === 'trailer') {
      sql += ' AND r.review_type = ?';
      params.push(type);
    }

    sql += ' ORDER BY r.created_at DESC';

    const [reviews] = await pool.query(sql, params);
    res.json({ reviews });
  } catch (err) {
    console.error('Fetch reviews error:', err);
    res.status(500).json({ error: 'Failed to load reviews.' });
  }
});

// POST /api/reviews/:movieId
router.post('/:movieId', authenticateToken, async (req, res) => {
  const { movieId } = req.params;
  const { review_type, rating, comment } = req.body;

  if (!['movie', 'trailer'].includes(review_type)) {
    return res.status(400).json({ error: "review_type must be 'movie' or 'trailer'." });
  }

  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
  }

  if (!comment || !comment.trim()) {
    return res.status(400).json({ error: 'Review comment cannot be empty.' });
  }

  try {
    await pool.query(
      `INSERT INTO reviews (movie_id, user_id, review_type, rating, comment)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment), created_at = CURRENT_TIMESTAMP`,
      [movieId, req.user.id, review_type, numericRating, comment.trim()]
    );

    res.status(201).json({ message: `${review_type === 'trailer' ? 'Trailer' : 'Movie'} review saved.` });
  } catch (err) {
    console.error('Save review error:', err);
    res.status(500).json({ error: 'Failed to submit review.' });
  }
});

module.exports = router;
