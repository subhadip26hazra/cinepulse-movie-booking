const express = require('express');
const pool = require('../config/db');

const router = express.Router();

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// GET /api/halls?city=Kolkata
router.get('/', async (req, res) => {
  const { city } = req.query;
  try {
    let sql = 'SELECT * FROM halls';
    const params = [];
    if (city && city !== 'ALL') {
      sql += ' WHERE LOWER(city_name) = LOWER(?)';
      params.push(city.trim());
    }
    sql += ' ORDER BY city_name ASC, hall_name ASC';

    const [halls] = await pool.query(sql, params);
    const [cityRows] = await pool.query('SELECT DISTINCT city_name FROM halls ORDER BY city_name ASC');

    res.json({
      halls: halls.map((h) => ({
        ...h,
        maps_url: `https://www.google.com/maps/search/?api=1&query=${h.latitude},${h.longitude}`
      })),
      cities: cityRows.map((c) => c.city_name)
    });
  } catch (err) {
    console.error('Fetch halls error:', err);
    res.status(500).json({ error: 'Failed to load cinema halls.' });
  }
});

// GET /api/halls/nearest?lat=22.57&lng=88.36&city=ALL
router.get('/nearest', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const city = req.query.city;

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'Valid latitude (lat) and longitude (lng) are required.' });
  }

  try {
    let sql = 'SELECT * FROM halls';
    const params = [];
    if (city && city !== 'ALL') {
      sql += ' WHERE LOWER(city_name) = LOWER(?)';
      params.push(city.trim());
    }

    const [halls] = await pool.query(sql, params);
    const ranked = halls
      .map((h) => {
        const dist = haversineKm(lat, lng, Number(h.latitude), Number(h.longitude));
        return {
          ...h,
          distance_km: Number(dist.toFixed(2)),
          maps_url: `https://www.google.com/maps/dir/?api=1&origin=${lat},${lng}&destination=${h.latitude},${h.longitude}`
        };
      })
      .sort((a, b) => a.distance_km - b.distance_km);

    res.json({
      userLocation: { lat, lng },
      nearestHall: ranked[0] || null,
      halls: ranked
    });
  } catch (err) {
    console.error('Nearest hall error:', err);
    res.status(500).json({ error: 'Failed to locate nearest cinema hall.' });
  }
});

module.exports = router;
