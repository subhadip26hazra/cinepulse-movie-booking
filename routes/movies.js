const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// Helper to parse Google News RSS XML items without external XML dependencies
function parseGoogleNewsRss(xml) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null && items.length < 6) {
    const block = match[1];
    const extract = (tag) => {
      const m = new RegExp(`<${tag}[^>]*>([\s\S]*?)<\/${tag}>`, 'i').exec(block);
      if (!m) return '';
      return m[1]
        .replace(/<!\[CDATA\[|\]\]>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .trim();
    };
    const title = extract('title');
    const link = extract('link');
    const pubDate = extract('pubDate');
    const source = extract('source') || 'Google News';
    if (title && link) {
      items.push({ title, link, pubDate, source });
    }
  }
  return items;
}

// GET /api/movies?city=Kolkata
router.get('/', async (req, res) => {
  const { city } = req.query;
  try {
    const [movies] = await pool.query(`
      SELECT
        m.*,
        ROUND(AVG(CASE WHEN r.review_type = 'movie' THEN r.rating END), 1) AS avg_movie_rating,
        COUNT(CASE WHEN r.review_type = 'movie' THEN 1 END) AS movie_review_count,
        ROUND(AVG(CASE WHEN r.review_type = 'trailer' THEN r.rating END), 1) AS avg_trailer_rating,
        COUNT(CASE WHEN r.review_type = 'trailer' THEN 1 END) AS trailer_review_count
      FROM movies m
      LEFT JOIN reviews r ON m.id = r.movie_id
      GROUP BY m.id
      ORDER BY m.id ASC
    `);

    let showSql = `
      SELECT s.id, s.movie_id, s.hall_id, s.screen_name, s.show_time,
             s.total_seats, s.available_seats, s.ticket_price,
             h.hall_name, h.city_name, h.location_address, h.latitude, h.longitude
      FROM showtimes s
      JOIN halls h ON s.hall_id = h.id
    `;
    const params = [];
    if (city && city !== 'ALL') {
      showSql += ' WHERE LOWER(h.city_name) = LOWER(?)';
      params.push(city.trim());
    }
    showSql += ' ORDER BY s.show_time ASC';

    const [showtimes] = await pool.query(showSql, params);

    const showtimesByMovie = showtimes.reduce((acc, st) => {
      if (!acc[st.movie_id]) acc[st.movie_id] = [];
      acc[st.movie_id].push(st);
      return acc;
    }, {});

    const enriched = movies
      .map((m) => ({
        ...m,
        showtimes: showtimesByMovie[m.id] || []
      }))
      .filter((m) => !city || city === 'ALL' || m.showtimes.length > 0);

    res.json({ movies: enriched });
  } catch (err) {
    console.error('Fetch movies error:', err);
    res.status(500).json({ error: 'Failed to load movies.' });
  }
});

// GET /api/movies/:id/google-live - Real-time Google News + Wikipedia Summary + Live Google Search links
router.get('/:id/google-live', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, title, release_year, genre, cast_info FROM movies WHERE id = ?', [req.params.id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Movie not found.' });
    }
    const movie = rows[0];
    const query = encodeURIComponent(`${movie.title} ${movie.release_year} Bollywood movie`);
    const rssUrl = `https://news.google.com/rss/search?q=${query}&hl=en-IN&gl=IN&ceid=IN:en`;
    const googleSearchUrl = `https://www.google.com/search?q=${query}`;
    const googleReviewsUrl = `https://www.google.com/search?q=${encodeURIComponent(movie.title + ' movie reviews box office')}`;

    let news = [];
    let wikiSummary = null;
    let liveStatus = 'LIVE';

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const rssRes = await fetch(rssUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'CinePulseBot/1.0' }
      });
      clearTimeout(timer);
      if (rssRes.ok) {
        const xml = await rssRes.text();
        news = parseGoogleNewsRss(xml);
      }
    } catch (e) {
      liveStatus = 'OFFLINE_FALLBACK';
    }

    try {
      const wikiTitle = encodeURIComponent(movie.title.replace(/ /g, '_'));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const wikiRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${wikiTitle}_(film)`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'CinePulseBot/1.0' }
      });
      clearTimeout(timer);
      if (wikiRes.ok) {
        const w = await wikiRes.json();
        if (w.extract) {
          wikiSummary = {
            title: w.title,
            extract: w.extract,
            url: w.content_urls?.desktop?.page || ''
          };
        }
      }
    } catch (e) {
      // Optional Wikipedia summary failed; ignore gracefully
    }

    res.json({
      movie: movie.title,
      liveStatus,
      fetchedAt: new Date().toISOString(),
      googleSearchUrl,
      googleReviewsUrl,
      wikiSummary,
      news
    });
  } catch (err) {
    console.error('Google live data error:', err);
    res.status(500).json({ error: 'Failed to fetch live Google movie data.' });
  }
});

// GET /api/movies/:id/trailer-redirect
router.get('/:id/trailer-redirect', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT youtube_trailer_url FROM movies WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Movie not found.' });
    return res.redirect(302, rows[0].youtube_trailer_url);
  } catch (err) {
    res.status(500).json({ error: 'Failed to redirect to trailer.' });
  }
});

module.exports = router;
