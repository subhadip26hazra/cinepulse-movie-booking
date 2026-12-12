const express = require('express');
const crypto = require('crypto');
const PDFDocument = require('pdfkit');
const pool = require('../config/db');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

const sseClients = new Map();

function broadcastSeatUpdate(showtimeId, payload) {
  const clients = sseClients.get(String(showtimeId));
  if (!clients) return;
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    res.write(data);
  }
}

// GET /api/bookings/stream/:showtimeId - Live SSE stream
router.get('/stream/:showtimeId', (req, res) => {
  const { showtimeId } = req.params;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const key = String(showtimeId);
  if (!sseClients.has(key)) sseClients.set(key, new Set());
  sseClients.get(key).add(res);

  res.write(`data: ${JSON.stringify({ type: 'connected', showtimeId: Number(showtimeId) })}\n\n`);

  const heartbeat = setInterval(() => {
    res.write(': keep-alive\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    const clients = sseClients.get(key);
    if (clients) {
      clients.delete(res);
      if (clients.size === 0) sseClients.delete(key);
    }
  });
});

// GET /api/bookings/showtime/:showtimeId
router.get('/showtime/:showtimeId', async (req, res) => {
  const { showtimeId } = req.params;
  try {
    const [[showtime]] = await pool.query(
      `SELECT s.*, m.title AS movie_title, h.hall_name, h.city_name, h.location_address
       FROM showtimes s
       JOIN movies m ON s.movie_id = m.id
       JOIN halls h ON s.hall_id = h.id
       WHERE s.id = ?`,
      [showtimeId]
    );

    if (!showtime) {
      return res.status(404).json({ error: 'Showtime not found.' });
    }

    const [bookedRows] = await pool.query(
      "SELECT seat_number FROM bookings WHERE showtime_id = ? AND booking_status = 'CONFIRMED'",
      [showtimeId]
    );

    res.json({
      showtime,
      bookedSeats: bookedRows.map((r) => r.seat_number),
      serverTime: new Date().toISOString()
    });
  } catch (err) {
    console.error('Fetch showtime seats error:', err);
    res.status(500).json({ error: 'Failed to load seat map.' });
  }
});

// GET /api/bookings/my - User Panel tickets & receipts
router.get('/my', authenticateToken, async (req, res) => {
  try {
    const [bookings] = await pool.query(
      `SELECT b.id, b.booking_code, b.payment_ref, b.payment_method, b.payment_status,
              b.booking_status, b.amount_paid, b.seat_number, b.booked_at, b.showtime_id,
              s.screen_name, s.show_time, m.title AS movie_title, h.hall_name, h.city_name
       FROM bookings b
       JOIN showtimes s ON b.showtime_id = s.id
       JOIN halls h ON s.hall_id = h.id
       JOIN movies m ON s.movie_id = m.id
       WHERE b.user_id = ?
       ORDER BY b.booked_at DESC`,
      [req.user.id]
    );
    res.json({ bookings });
  } catch (err) {
    console.error('Fetch user bookings error:', err);
    res.status(500).json({ error: 'Failed to load your bookings.' });
  }
});

// POST /api/bookings - User can book MULTIPLE seats at once; booked seats are locked from all other users
router.post('/', authenticateToken, async (req, res) => {
  const { showtime_id, seat_number, seat_numbers, payment_method = 'UPI' } = req.body;
  const userId = req.user.id;

  const rawSeats = Array.isArray(seat_numbers) && seat_numbers.length > 0
    ? seat_numbers
    : (seat_number ? [seat_number] : []);

  if (!showtime_id || rawSeats.length === 0) {
    return res.status(400).json({ error: 'showtime_id and at least one seat are required.' });
  }

  if (!['UPI', 'CARD', 'NETBANKING'].includes(payment_method)) {
    return res.status(400).json({ error: 'Invalid payment method.' });
  }

  const normalizedSeats = [...new Set(rawSeats.map((s) => String(s).trim().toUpperCase()))];
  for (const s of normalizedSeats) {
    if (!/^[A-D][1-8]$/.test(s)) {
      return res.status(400).json({ error: `Invalid seat number "${s}". Valid seats are A1 through D8.` });
    }
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [showtimeRows] = await connection.query(
      `SELECT s.id, s.available_seats, s.ticket_price, s.screen_name, s.show_time,
              m.title AS movie_title, h.hall_name, h.city_name, h.location_address
       FROM showtimes s
       JOIN movies m ON s.movie_id = m.id
       JOIN halls h ON s.hall_id = h.id
       WHERE s.id = ? FOR UPDATE`,
      [showtime_id]
    );

    if (showtimeRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Showtime not found.' });
    }

    const showtime = showtimeRows[0];
    if (showtime.available_seats < normalizedSeats.length) {
      await connection.rollback();
      return res.status(409).json({
        error: `Only ${showtime.available_seats} seat(s) remaining for this showtime.`
      });
    }

    // Lock & check if ANY requested seat was already booked by another user
    const placeholders = normalizedSeats.map(() => '?').join(',');
    const [takenSeats] = await connection.query(
      `SELECT seat_number FROM bookings WHERE showtime_id = ? AND seat_number IN (${placeholders}) FOR UPDATE`,
      [showtime_id, ...normalizedSeats]
    );

    if (takenSeats.length > 0) {
      await connection.rollback();
      const takenList = takenSeats.map((r) => r.seat_number).join(', ');
      return res.status(409).json({
        error: `Seat(s) ${takenList} were just booked by another user. Please choose different seats.`
      });
    }

    const paymentRef = 'SIMPAY-' + crypto.randomBytes(5).toString('hex').toUpperCase();
    const createdBookings = [];

    for (const seat of normalizedSeats) {
      const bookingCode = 'CP-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      const [insertRes] = await connection.query(
        `INSERT INTO bookings
         (booking_code, payment_ref, payment_method, payment_status, booking_status, amount_paid, user_id, showtime_id, seat_number)
         VALUES (?, ?, ?, 'PAID', 'CONFIRMED', ?, ?, ?, ?)`,
        [bookingCode, paymentRef, payment_method, showtime.ticket_price, userId, showtime_id, seat]
      );
      createdBookings.push({
        id: insertRes.insertId,
        booking_code: bookingCode,
        seat_number: seat,
        amount_paid: showtime.ticket_price
      });
    }

    await connection.query(
      'UPDATE showtimes SET available_seats = available_seats - ? WHERE id = ?',
      [normalizedSeats.length, showtime_id]
    );

    await connection.commit();

    const remainingSeats = showtime.available_seats - normalizedSeats.length;

    broadcastSeatUpdate(showtime_id, {
      type: 'seats_booked',
      showtimeId: Number(showtime_id),
      seatNumbers: normalizedSeats,
      availableSeats: remainingSeats,
      timestamp: new Date().toISOString()
    });

    const totalPaid = Number(showtime.ticket_price) * normalizedSeats.length;

    res.status(201).json({
      message: `Simulated payment successful! ${normalizedSeats.length} ticket(s) confirmed.`,
      booking: {
        id: createdBookings[0].id,
        booking_codes: createdBookings.map((b) => b.booking_code),
        booking_code: createdBookings.map((b) => b.booking_code).join(', '),
        payment_ref: paymentRef,
        payment_method,
        payment_status: 'PAID',
        booking_status: 'CONFIRMED',
        amount_paid: totalPaid,
        showtime_id: Number(showtime_id),
        movie_title: showtime.movie_title,
        hall_name: showtime.hall_name,
        city_name: showtime.city_name,
        screen_name: showtime.screen_name,
        show_time: showtime.show_time,
        seat_numbers: normalizedSeats,
        seat_number: normalizedSeats.join(', '),
        user_name: req.user.name,
        user_email: req.user.email,
        available_seats: remainingSeats
      }
    });
  } catch (err) {
    await connection.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        error: 'One or more selected seats were just booked by another user.'
      });
    }
    console.error('Booking error:', err);
    res.status(500).json({ error: 'Booking failed due to a server error.' });
  } finally {
    connection.release();
  }
});

// GET /api/bookings/:id/receipt-pdf - PDF Receipt (includes all seats in the same payment_ref)
router.get('/:id/receipt-pdf', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT b.*, s.screen_name, s.show_time, h.hall_name, h.city_name, h.location_address,
              m.title AS movie_title, u.name AS user_name, u.email AS user_email
       FROM bookings b
       JOIN showtimes s ON b.showtime_id = s.id
       JOIN halls h ON s.hall_id = h.id
       JOIN movies m ON s.movie_id = m.id
       JOIN users u ON b.user_id = u.id
       WHERE b.id = ?`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Booking receipt not found.' });
    }

    const primary = rows[0];
    if (primary.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied.' });
    }

    // Fetch all seats purchased in the same payment_ref transaction
    const [groupRows] = await pool.query(
      'SELECT booking_code, seat_number, amount_paid FROM bookings WHERE payment_ref = ? ORDER BY seat_number ASC',
      [primary.payment_ref]
    );

    const allSeats = groupRows.map((r) => r.seat_number).join(', ');
    const allCodes = groupRows.map((r) => r.booking_code).join(', ');
    const totalPaid = groupRows.reduce((sum, r) => sum + Number(r.amount_paid), 0);

    const doc = new PDFDocument({ size: 'A5', margin: 36 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="CinePulse_Receipt_${primary.payment_ref}.pdf"`);
    doc.pipe(res);

    doc.rect(0, 0, doc.page.width, 72).fill('#0b0f17');
    doc.fillColor('#38bdf8').fontSize(19).font('Helvetica-Bold').text('CINEPULSE E-TICKET RECEIPT', 36, 22);
    doc.fillColor('#94a3b8').fontSize(9).font('Helvetica').text('Simulated Payment Demo • Not a Real Financial Transaction', 36, 46);

    doc.moveDown(2.5);
    doc.fillColor('#0f172a');

    const row = (label, val) => {
      doc.font('Helvetica-Bold').fontSize(10).text(label + ':', 36, doc.y, { continued: true, width: 130 });
      doc.font('Helvetica').text(' ' + String(val));
      doc.moveDown(0.45);
    };

    row('Booking Code(s)', allCodes);
    row('Status', primary.booking_status);
    row('Movie', primary.movie_title);
    row('Cinema Hall', `${primary.hall_name} (${primary.city_name})`);
    row('Location', primary.location_address);
    row('Screen', primary.screen_name);
    row('Showtime', new Date(primary.show_time).toLocaleString());
    row('Seats Booked', `${allSeats} (${groupRows.length} Ticket${groupRows.length > 1 ? 's' : ''})`);

    doc.moveDown(0.5);
    doc.moveTo(36, doc.y).lineTo(doc.page.width - 36, doc.y).stroke('#cbd5e1');
    doc.moveDown(0.8);

    row('Customer Name', primary.user_name);
    row('Email', primary.user_email);
    row('Payment Method', primary.payment_method + ' (Simulated)');
    row('Payment Ref', primary.payment_ref);
    row('Payment Status', primary.payment_status);
    row('Total Paid', 'INR ' + totalPaid.toFixed(2));
    row('Booked At', new Date(primary.booked_at).toLocaleString());

    doc.moveDown(1.2);
    doc.fontSize(8.5).fillColor('#64748b').text(
      'Please present this PDF receipt at the cinema entrance. Seats are exclusively locked to your account.',
      36,
      doc.y,
      { align: 'center' }
    );

    doc.end();
  } catch (err) {
    console.error('PDF generation error:', err);
    res.status(500).json({ error: 'Failed to generate PDF receipt.' });
  }
});

module.exports = router;
