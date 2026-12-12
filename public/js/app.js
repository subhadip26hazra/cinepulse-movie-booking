const state = {
  token: localStorage.getItem('cinepulse_token') || null,
  user: JSON.parse(localStorage.getItem('cinepulse_user') || 'null'),
  movies: [],
  adminUsers: [],
  activeMovie: null,
  activeReviewType: 'movie',
  activeShowtime: null,
  bookedSeats: new Set(),
  selectedSeats: new Set(),
  lastBookingId: null,
  eventSource: null
};

const ROWS = ['A', 'B', 'C', 'D'];
const COLS = [1, 2, 3, 4, 5, 6, 7, 8];

function updateLiveClock() {
  document.getElementById('liveClock').textContent = new Date().toLocaleString();
}
setInterval(updateLiveClock, 1000);
updateLiveClock();

async function apiFetch(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function setFeedback(elId, msg, isError = false) {
  const el = document.getElementById(elId);
  el.textContent = msg;
  el.className = `feedback ${msg ? (isError ? 'error' : 'success') : ''}`;
}

function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
  if (id === 'bookingModal' && state.eventSource) {
    state.eventSource.close();
    state.eventSource = null;
  }
}

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => closeModal(btn.dataset.close));
});

// ---------- Navigation Views ----------
function switchView(viewId) {
  document.querySelectorAll('.view-section').forEach((v) => v.classList.add('hidden'));
  document.getElementById(viewId).classList.remove('hidden');
  document.querySelectorAll('.nav-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.view === viewId);
  });

  if (viewId === 'userPanelView') loadUserPanel();
  if (viewId === 'adminPanelView') loadAdminPanel();
}

document.querySelectorAll('.nav-tab').forEach((tab) => {
  tab.addEventListener('click', () => switchView(tab.dataset.view));
});

// ---------- Auth UI ----------
function syncAuthUI() {
  const greeting = document.getElementById('userGreeting');
  const authBtn = document.getElementById('authOpenBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const userNav = document.getElementById('userPanelNav');
  const adminNav = document.getElementById('adminPanelNav');

  if (state.user && state.token) {
    greeting.textContent = `${state.user.name} (${state.user.role.toUpperCase()})`;
    greeting.classList.remove('hidden');
    userNav.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
    authBtn.classList.add('hidden');
    adminNav.classList.toggle('hidden', state.user.role !== 'admin');
  } else {
    greeting.classList.add('hidden');
    userNav.classList.add('hidden');
    adminNav.classList.add('hidden');
    logoutBtn.classList.add('hidden');
    authBtn.classList.remove('hidden');
    switchView('moviesView');
  }
}

document.getElementById('authOpenBtn').addEventListener('click', () => {
  setFeedback('authFeedback', '');
  openModal('authModal');
});

document.getElementById('logoutBtn').addEventListener('click', () => {
  state.token = null;
  state.user = null;
  localStorage.removeItem('cinepulse_token');
  localStorage.removeItem('cinepulse_user');
  syncAuthUI();
});

document.querySelectorAll('[data-auth-tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('[data-auth-tab]').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const isLogin = tab.dataset.authTab === 'login';
    document.getElementById('loginForm').classList.toggle('hidden', !isLogin);
    document.getElementById('registerForm').classList.toggle('hidden', isLogin);
    setFeedback('authFeedback', '');
  });
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: document.getElementById('loginEmail').value,
        password: document.getElementById('loginPassword').value
      })
    });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('cinepulse_token', data.token);
    localStorage.setItem('cinepulse_user', JSON.stringify(data.user));
    syncAuthUI();
    closeModal('authModal');
  } catch (err) {
    setFeedback('authFeedback', err.message, true);
  }
});

document.getElementById('sendRegOtpBtn').addEventListener('click', async () => {
  const email = document.getElementById('regEmail').value.trim();
  if (!email) {
    setFeedback('authFeedback', 'Please enter your email first to receive OTP.', true);
    return;
  }
  const btn = document.getElementById('sendRegOtpBtn');
  btn.disabled = true;
  btn.textContent = 'Sending...';
  setFeedback('authFeedback', '');
  try {
    const data = await apiFetch('/api/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email, purpose: 'REGISTER' })
    });
    const banner = document.getElementById('demoOtpBanner');
    if (data.delivery === 'email') {
      banner.textContent = 'OTP email sent! Check your Inbox (or Spam) and enter the 6-digit code above.';
      banner.classList.remove('hidden');
      document.getElementById('regOtp').value = '';
      document.getElementById('regOtp').focus();
    } else {
      banner.textContent = `Preview OTP: ${data.demo_otp} (Add SMTP_USER & SMTP_PASS in .env to send real emails)`;
      banner.classList.remove('hidden');
      document.getElementById('regOtp').value = data.demo_otp;
    }
    setFeedback('authFeedback', data.message);
  } catch (err) {
    setFeedback('authFeedback', err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Resend OTP';
  }
});

document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('regName').value,
        email: document.getElementById('regEmail').value,
        phone: document.getElementById('regPhone').value,
        password: document.getElementById('regPassword').value,
        otp: document.getElementById('regOtp').value
      })
    });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('cinepulse_token', data.token);
    localStorage.setItem('cinepulse_user', JSON.stringify(data.user));
    syncAuthUI();
    closeModal('authModal');
  } catch (err) {
    setFeedback('authFeedback', err.message, true);
  }
});

// ---------- Bollywood Movies ----------
async function loadMovies(cityOverride = null) {
  try {
    const selectedCity = cityOverride !== null ? cityOverride : (document.getElementById('cityFilterSelect')?.value || 'ALL');
    const url = selectedCity && selectedCity !== 'ALL' ? `/api/movies?city=${encodeURIComponent(selectedCity)}` : '/api/movies';
    const data = await apiFetch(url);
    state.movies = data.movies;
    renderMovies();
  } catch (err) {
    document.getElementById('moviesGrid').innerHTML =
      `<p class="feedback error">Failed to load movies: ${err.message}</p>`;
  }
}

function renderMovies() {
  const grid = document.getElementById('moviesGrid');
  grid.innerHTML = '';

  const q = (document.getElementById('movieSearchInput')?.value || '').trim().toLowerCase();
  const filtered = q
    ? state.movies.filter((m) =>
        m.title.toLowerCase().includes(q) ||
        (m.cast_info || '').toLowerCase().includes(q) ||
        m.genre.toLowerCase().includes(q)
      )
    : state.movies;

  if (filtered.length === 0) {
    grid.innerHTML = '<p class="muted">No matching Bollywood movies found.</p>';
    return;
  }

  filtered.forEach((movie) => {
    const card = document.createElement('article');
    card.className = 'movie-card';

    const showtimeHtml = movie.showtimes
      .map((st) => {
        const dt = new Date(st.show_time).toLocaleString([], {
          month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
        });
        return `
          <div class="showtime-item">
            <div>
              <strong>${st.hall_name}</strong> <span class="hall-meta-tag">[${st.city_name}]</span><br />
              <span class="muted">${st.screen_name} &bull; ${dt} &bull; ₹${Number(st.ticket_price).toFixed(0)} &bull; ${st.available_seats}/${st.total_seats} left</span>
            </div>
            <button class="btn-book-slot" data-book-showtime="${st.id}" data-movie-id="${movie.id}">Book Seat</button>
          </div>
        `;
      })
      .join('');

    const fallbackThumb = movie.thumbnail_url.replace('maxresdefault.jpg', 'hqdefault.jpg');
    card.innerHTML = `
      <div class="thumb-frame">
        <img class="movie-thumb" src="${movie.thumbnail_url}" onerror="this.onerror=null;this.src='${fallbackThumb}';" alt="${movie.title} official thumbnail" />
        <a href="/api/movies/${movie.id}/trailer-redirect" target="_blank" rel="noopener noreferrer" class="poster-trailer-btn">&#9654; Trailer</a>
        <div class="poster-rating-bar">
          <span class="imdb-pill">IMDb &#9733; ${Number(movie.imdb_rating || 7.5).toFixed(1)}/10</span>
          <span class="google-pill">Google ${movie.google_liked_pct || 85}% Liked</span>
        </div>
      </div>
      <div class="movie-body">
        <div class="movie-title-row">
          <h3>${movie.title}</h3>
          <span class="genre-chip">${movie.genre}</span>
        </div>
        <div class="cast-line">${movie.cast_info} &bull; ${movie.duration_mins}m &bull; ${movie.release_year}</div>
        <p class="synopsis">${movie.synopsis}</p>
        <div class="ratings-row">
          <span class="rating-pill">Users: <strong>${movie.avg_movie_rating || 'New'} &#9733;</strong> (${movie.movie_review_count})</span>
          <span class="rating-pill">Trailer: <strong>${movie.avg_trailer_rating || 'New'} &#9733;</strong> (${movie.trailer_review_count})</span>
          ${movie.box_office ? `<span class="rating-pill"><strong>${movie.box_office}</strong></span>` : ''}
        </div>
        <div class="quick-rate-bar">
          <span style="font-weight:600;color:#92400e">Rate this movie:</span>
          <div class="star-picker" data-movie-id="${movie.id}">
            ${[1, 2, 3, 4, 5].map((s) => `<button type="button" class="star-btn" data-star="${s}" title="Rate ${s}/5">&#9733;</button>`).join('')}
          </div>
        </div>
        <div class="card-actions">
          <button class="btn btn-outline btn-sm" data-open-reviews="${movie.id}">Movie &amp; Trailer Reviews</button>
          <button class="btn btn-outline btn-sm" data-open-story="${movie.id}">Storyline, Script &amp; Google Live</button>
        </div>
        <div class="showtimes-box">${showtimeHtml || '<span class="muted">No showtimes</span>'}</div>
      </div>
    `;
    grid.appendChild(card);
  });

  grid.querySelectorAll('[data-open-reviews]').forEach((btn) => {
    btn.addEventListener('click', () => openReviewModal(Number(btn.dataset.openReviews)));
  });
  grid.querySelectorAll('[data-open-story]').forEach((btn) => {
    btn.addEventListener('click', () => openStoryModal(Number(btn.dataset.openStory)));
  });
  grid.querySelectorAll('[data-book-showtime]').forEach((btn) => {
    btn.addEventListener('click', () => openBookingModal(Number(btn.dataset.movieId), Number(btn.dataset.bookShowtime)));
  });
  grid.querySelectorAll('.star-picker .star-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!state.token) {
        openModal('authModal');
        return;
      }
      const movieId = Number(btn.parentElement.dataset.movieId);
      const rating = Number(btn.dataset.star);
      try {
        await apiFetch(`/api/reviews/${movieId}`, {
          method: 'POST',
          body: JSON.stringify({
            review_type: 'movie',
            rating,
            comment: `Rated ${rating}/5 stars.`
          })
        });
        await loadMovies();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

// ---------- Reviews ----------
async function openReviewModal(movieId) {
  const movie = state.movies.find((m) => m.id === movieId);
  if (!movie) return;
  state.activeMovie = movie;
  state.activeReviewType = 'movie';
  document.getElementById('reviewModalTitle').textContent = `${movie.title} — Reviews`;
  document.getElementById('reviewYoutubeBtn').href = `/api/movies/${movie.id}/trailer-redirect`;
  document.getElementById('reviewComment').value = '';
  setFeedback('reviewFeedback', '');
  document.querySelectorAll('[data-review-tab]').forEach((t) => t.classList.toggle('active', t.dataset.reviewTab === 'movie'));
  openModal('reviewModal');
  await loadReviews();
}

document.querySelectorAll('[data-review-tab]').forEach((tab) => {
  tab.addEventListener('click', async () => {
    document.querySelectorAll('[data-review-tab]').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    state.activeReviewType = tab.dataset.reviewTab;
    await loadReviews();
  });
});

async function loadReviews() {
  const list = document.getElementById('reviewsList');
  list.innerHTML = '<p class="muted">Loading...</p>';
  try {
    const data = await apiFetch(`/api/reviews/${state.activeMovie.id}?type=${state.activeReviewType}`);
    if (data.reviews.length === 0) {
      list.innerHTML = `<p class="muted">No ${state.activeReviewType} reviews yet.</p>`;
      return;
    }
    list.innerHTML = data.reviews.map((r) => `
      <div class="review-item">
        <div class="review-item-head">
          <strong>${r.author_name}</strong>
          <span class="stars">${'&#9733;'.repeat(r.rating)}${'&#9734;'.repeat(5 - r.rating)}</span>
        </div>
        <p>${r.comment}</p>
        <small class="muted">${new Date(r.created_at).toLocaleString()}</small>
      </div>
    `).join('');
  } catch (err) {
    list.innerHTML = `<p class="feedback error">${err.message}</p>`;
  }
}

document.getElementById('reviewForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.token) return setFeedback('reviewFeedback', 'Please log in first.', true);
  try {
    const data = await apiFetch(`/api/reviews/${state.activeMovie.id}`, {
      method: 'POST',
      body: JSON.stringify({
        review_type: state.activeReviewType,
        rating: Number(document.getElementById('reviewRating').value),
        comment: document.getElementById('reviewComment').value
      })
    });
    setFeedback('reviewFeedback', data.message);
    document.getElementById('reviewComment').value = '';
    await loadReviews();
    await loadMovies();
  } catch (err) {
    setFeedback('reviewFeedback', err.message, true);
  }
});

// ---------- Live Booking + Simulated Payment + PDF Receipt ----------
function updateSeatSummaryUI() {
  const list = [...state.selectedSeats].sort();
  document.getElementById('selectedSeatLabel').textContent = list.length ? list.join(', ') : 'None';
  const price = state.activeShowtime ? Number(state.activeShowtime.ticket_price) : 0;
  document.getElementById('selectedTotalLabel').textContent = `₹${(list.length * price).toFixed(0)}`;
  document.getElementById('proceedPaymentBtn').disabled = list.length === 0;
}

async function openBookingModal(movieId, showtimeId) {
  state.selectedSeats = new Set();
  setFeedback('bookingFeedback', '');

  try {
    const data = await apiFetch(`/api/bookings/showtime/${showtimeId}`);
    state.activeShowtime = data.showtime;
    state.bookedSeats = new Set(data.bookedSeats);
    updateSeatSummaryUI();

    document.getElementById('bookingMovieTitle').textContent = `${data.showtime.movie_title} — Live Booking`;
    document.getElementById('bookingShowtimeMeta').textContent =
      `${data.showtime.hall_name} (${data.showtime.city_name}) • ${data.showtime.screen_name} • ${new Date(data.showtime.show_time).toLocaleString()} • ₹${Number(data.showtime.ticket_price).toFixed(0)}/seat`;
    document.getElementById('liveAvailableCount').textContent = data.showtime.available_seats;

    renderSeatGrid();
    connectLiveStream(showtimeId);
    openModal('bookingModal');
  } catch (err) {
    alert(err.message);
  }
}

function connectLiveStream(showtimeId) {
  if (state.eventSource) state.eventSource.close();
  const es = new EventSource(`/api/bookings/stream/${showtimeId}`);
  es.onmessage = (event) => {
    const payload = JSON.parse(event.data);
    if (payload.type === 'seats_booked') {
      const taken = [];
      (payload.seatNumbers || []).forEach((s) => {
        state.bookedSeats.add(s);
        if (state.selectedSeats.has(s)) {
          state.selectedSeats.delete(s);
          taken.push(s);
        }
      });
      document.getElementById('liveAvailableCount').textContent = payload.availableSeats;
      updateSeatSummaryUI();
      if (taken.length) {
        setFeedback('bookingFeedback', `Seat(s) ${taken.join(', ')} were just booked by another user!`, true);
      }
      renderSeatGrid();
      loadMovies();
    }
  };
  state.eventSource = es;
}

function renderSeatGrid() {
  const grid = document.getElementById('seatGrid');
  grid.innerHTML = '';
  ROWS.forEach((row) => {
    COLS.forEach((col) => {
      const seatId = `${row}${col}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = seatId;
      btn.className = 'seat-btn';
      if (state.bookedSeats.has(seatId)) {
        btn.classList.add('booked');
        btn.disabled = true;
      } else if (state.selectedSeats.has(seatId)) {
        btn.classList.add('selected');
      }
      btn.addEventListener('click', () => {
        if (state.bookedSeats.has(seatId)) return;
        if (state.selectedSeats.has(seatId)) {
          state.selectedSeats.delete(seatId);
        } else {
          state.selectedSeats.add(seatId);
        }
        updateSeatSummaryUI();
        renderSeatGrid();
      });
      grid.appendChild(btn);
    });
  });
}

document.getElementById('proceedPaymentBtn').addEventListener('click', () => {
  if (!state.token) {
    openModal('authModal');
    return;
  }
  const seats = [...state.selectedSeats].sort();
  if (seats.length === 0 || !state.activeShowtime) return;
  const total = seats.length * Number(state.activeShowtime.ticket_price);
  document.getElementById('paymentSummary').innerHTML = `
    <strong>Movie:</strong> ${state.activeShowtime.movie_title}<br/>
    <strong>Screen:</strong> ${state.activeShowtime.screen_name}<br/>
    <strong>Seats (${seats.length}):</strong> ${seats.join(', ')}<br/>
    <strong>Total Amount:</strong> ₹${total.toFixed(2)}
  `;
  setFeedback('paymentFeedback', '');
  openModal('paymentModal');
});

document.getElementById('paymentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payBtn = document.getElementById('payNowBtn');
  payBtn.disabled = true;
  payBtn.textContent = 'Processing Payment...';
  setFeedback('paymentFeedback', '');

  try {
    const seats = [...state.selectedSeats].sort();
    const data = await apiFetch('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        showtime_id: state.activeShowtime.id,
        seat_numbers: seats,
        payment_method: document.getElementById('paymentMethod').value
      })
    });

    closeModal('paymentModal');
    closeModal('bookingModal');
    state.selectedSeats = new Set();
    loadMovies();
    showReceiptModal(data.booking);
  } catch (err) {
    setFeedback('paymentFeedback', err.message, true);
  } finally {
    payBtn.disabled = false;
    payBtn.textContent = 'Pay & Confirm Ticket';
  }
});

function showReceiptModal(b) {
  state.lastBookingId = b.id;
  document.getElementById('receiptDetails').innerHTML = `
    <strong>Booking Code:</strong> <code>${b.booking_code}</code><br/>
    <strong>Payment Ref:</strong> <code>${b.payment_ref}</code> (${b.payment_method})<br/>
    <strong>Status:</strong> ${b.booking_status} / ${b.payment_status}<br/>
    <strong>Movie:</strong> ${b.movie_title}<br/>
    <strong>Cinema Hall:</strong> ${b.hall_name || ''} (${b.city_name || ''})<br/>
    <strong>Screen:</strong> ${b.screen_name}<br/>
    <strong>Seat:</strong> ${b.seat_number}<br/>
    <strong>Amount Paid:</strong> ₹${Number(b.amount_paid).toFixed(2)}
  `;
  openModal('receiptModal');
}

async function downloadReceiptPdf(bookingId, code = 'Receipt') {
  try {
    const res = await fetch(`/api/bookings/${bookingId}/receipt-pdf`, {
      headers: { Authorization: `Bearer ${state.token}` }
    });
    if (!res.ok) throw new Error('Failed to download PDF');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CinePulse_Receipt_${code}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    alert(err.message);
  }
}

document.getElementById('downloadReceiptPdfBtn').addEventListener('click', () => {
  if (state.lastBookingId) downloadReceiptPdf(state.lastBookingId, state.lastBookingId);
});

// ---------- USER PANEL ----------
async function loadUserPanel() {
  try {
    const [meData, bookData] = await Promise.all([apiFetch('/api/auth/me'), apiFetch('/api/bookings/my')]);
    const u = meData.user;
    document.getElementById('userProfileCard').innerHTML = `
      <div class="stat-card"><div class="stat-label">Name</div><div class="stat-val" style="font-size:1.1rem">${u.name}</div></div>
      <div class="stat-card"><div class="stat-label">Status &amp; OTP</div><div class="stat-val" style="font-size:1.05rem">${u.status} ${u.is_verified ? '✓ Verified' : ''}</div></div>
      <div class="stat-card"><div class="stat-label">Active Tickets</div><div class="stat-val">${meData.stats.active_bookings}</div></div>
      <div class="stat-card"><div class="stat-label">Reviews Posted</div><div class="stat-val">${meData.stats.total_reviews}</div></div>
    `;

    const list = document.getElementById('userBookingsList');
    if (bookData.bookings.length === 0) {
      list.innerHTML = '<p class="muted">You have not booked any tickets yet.</p>';
      return;
    }
    list.innerHTML = bookData.bookings.map((b) => `
      <div class="ticket-card">
        <strong>${b.movie_title}</strong> — ${b.hall_name || ''} (${b.city_name || ''}) | ${b.screen_name}
        <div>Seat: <strong>${b.seat_number}</strong> &bull; Code: <code>${b.booking_code}</code></div>
        <div class="muted">Pay Ref: ${b.payment_ref} (${b.payment_method} - ${b.payment_status}) &bull; ₹${Number(b.amount_paid).toFixed(2)}</div>
        <div class="muted">Showtime: ${new Date(b.show_time).toLocaleString()}</div>
        <button class="btn btn-outline btn-sm" onclick="window.__dlPdf(${b.id}, '${b.booking_code}')">Download PDF Receipt</button>
      </div>
    `).join('');
  } catch (err) {
    document.getElementById('userBookingsList').innerHTML = `<p class="feedback error">${err.message}</p>`;
  }
}
window.__dlPdf = downloadReceiptPdf;

// ---------- ADMIN PANEL (User Status + Full CRUD) ----------
document.querySelectorAll('[data-admin-tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('[data-admin-tab]').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const target = tab.dataset.adminTab;
    document.getElementById('adminUsersTab').classList.toggle('hidden', target !== 'users');
    document.getElementById('adminMoviesTab').classList.toggle('hidden', target !== 'movies');
    document.getElementById('adminBookingsTab').classList.toggle('hidden', target !== 'bookings');
  });
});

async function loadAdminPanel() {
  try {
    const [statsRes, usersRes, bookingsRes] = await Promise.all([
      apiFetch('/api/admin/stats'),
      apiFetch('/api/admin/users'),
      apiFetch('/api/admin/bookings')
    ]);
    const s = statsRes.stats;
    document.getElementById('adminStatsGrid').innerHTML = `
      <div class="stat-card"><div class="stat-label">Total Users</div><div class="stat-val">${s.total_users}</div></div>
      <div class="stat-card"><div class="stat-label">Active / Blocked</div><div class="stat-val">${s.active_users} / ${s.blocked_users}</div></div>
      <div class="stat-card"><div class="stat-label">Bollywood Movies</div><div class="stat-val">${s.total_movies}</div></div>
      <div class="stat-card"><div class="stat-label">Simulated Revenue</div><div class="stat-val">₹${Number(s.total_revenue).toFixed(0)}</div></div>
    `;

    state.adminUsers = usersRes.users;
    document.getElementById('adminUsersBody').innerHTML = usersRes.users.map((u) => `
      <tr>
        <td>${u.id}</td>
        <td>${u.name}</td>
        <td>${u.email}</td>
        <td><span class="badge ${u.role === 'admin' ? 'badge-admin' : ''}">${u.role}</span></td>
        <td><span class="badge ${u.status === 'ACTIVE' ? 'badge-active' : 'badge-blocked'}">${u.status}</span></td>
        <td>${u.bookings_count}</td>
        <td>${u.reviews_count}</td>
        <td>
          <button class="btn btn-outline btn-sm" onclick="window.__editUser(${u.id})">Edit</button>
          <button class="btn btn-danger btn-sm" onclick="window.__delUser(${u.id})">Delete</button>
        </td>
      </tr>
    `).join('');

    document.getElementById('adminMoviesBody').innerHTML = state.movies.map((m) => `
      <tr>
        <td>${m.id}</td>
        <td><img class="thumb-mini" src="${m.thumbnail_url}" alt="${m.title}" /></td>
        <td>${m.title}</td>
        <td>${m.genre}</td>
        <td>${m.release_year}</td>
        <td>
          <button class="btn btn-outline btn-sm" onclick="window.__editMovie(${m.id})">Edit</button>
          <button class="btn btn-danger btn-sm" onclick="window.__delMovie(${m.id})">Delete</button>
        </td>
      </tr>
    `).join('');

    document.getElementById('adminBookingsBody').innerHTML = bookingsRes.bookings.map((b) => `
      <tr>
        <td><code>${b.booking_code}</code></td>
        <td>${b.user_name}<br/><small class="muted">${b.user_email}</small></td>
        <td>${b.movie_title}</td>
        <td><strong>${b.seat_number}</strong></td>
        <td>${b.payment_method} (${b.payment_status})<br/><small>₹${Number(b.amount_paid).toFixed(0)}</small></td>
        <td><span class="badge badge-active">${b.booking_status}</span></td>
        <td><button class="btn btn-danger btn-sm" onclick="window.__cancelBooking(${b.id})">Cancel</button></td>
      </tr>
    `).join('');
  } catch (err) {
    alert(err.message);
  }
}

// Admin User CRUD
document.getElementById('adminAddUserBtn').addEventListener('click', () => {
  document.getElementById('adminUserModalTitle').textContent = 'Create New User';
  document.getElementById('adminEditUserId').value = '';
  document.getElementById('adminUserName').value = '';
  document.getElementById('adminUserEmail').value = '';
  document.getElementById('adminUserPass').value = '';
  document.getElementById('adminUserEmailWrap').classList.remove('hidden');
  document.getElementById('adminUserPassWrap').classList.remove('hidden');
  document.getElementById('adminUserEmail').required = true;
  document.getElementById('adminUserPass').required = true;
  setFeedback('adminUserFeedback', '');
  openModal('adminUserModal');
});

window.__editUser = (id) => {
  const u = state.adminUsers.find((x) => x.id === id);
  if (!u) return;
  document.getElementById('adminUserModalTitle').textContent = `Edit User #${u.id}`;
  document.getElementById('adminEditUserId').value = u.id;
  document.getElementById('adminUserName').value = u.name;
  document.getElementById('adminUserRole').value = u.role;
  document.getElementById('adminUserStatus').value = u.status;
  document.getElementById('adminUserEmailWrap').classList.add('hidden');
  document.getElementById('adminUserPassWrap').classList.add('hidden');
  document.getElementById('adminUserEmail').required = false;
  document.getElementById('adminUserPass').required = false;
  setFeedback('adminUserFeedback', '');
  openModal('adminUserModal');
};

document.getElementById('adminUserForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const editId = document.getElementById('adminEditUserId').value;
  try {
    if (editId) {
      await apiFetch(`/api/admin/users/${editId}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: document.getElementById('adminUserName').value,
          role: document.getElementById('adminUserRole').value,
          status: document.getElementById('adminUserStatus').value
        })
      });
    } else {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('adminUserName').value,
          email: document.getElementById('adminUserEmail').value,
          password: document.getElementById('adminUserPass').value,
          role: document.getElementById('adminUserRole').value,
          status: document.getElementById('adminUserStatus').value
        })
      });
    }
    closeModal('adminUserModal');
    loadAdminPanel();
  } catch (err) {
    setFeedback('adminUserFeedback', err.message, true);
  }
});

window.__delUser = async (id) => {
  if (!confirm('Delete this user permanently?')) return;
  try {
    await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
    loadAdminPanel();
  } catch (err) {
    alert(err.message);
  }
};

// Admin Movie CRUD
document.getElementById('adminAddMovieBtn').addEventListener('click', () => {
  document.getElementById('adminMovieModalTitle').textContent = 'Add Bollywood Movie';
  document.getElementById('adminEditMovieId').value = '';
  document.getElementById('adminMovieForm').reset();
  document.getElementById('adminMovieThumb').value = '/images/jawan.svg';
  setFeedback('adminMovieFeedback', '');
  openModal('adminMovieModal');
});

window.__editMovie = (id) => {
  const m = state.movies.find((x) => x.id === id);
  if (!m) return;
  document.getElementById('adminMovieModalTitle').textContent = `Edit ${m.title}`;
  document.getElementById('adminEditMovieId').value = m.id;
  document.getElementById('adminMovieTitle').value = m.title;
  document.getElementById('adminMovieCast').value = m.cast_info || '';
  document.getElementById('adminMovieGenre').value = m.genre;
  document.getElementById('adminMovieDuration').value = m.duration_mins;
  document.getElementById('adminMovieYear').value = m.release_year;
  document.getElementById('adminMovieThumb').value = m.thumbnail_url;
  document.getElementById('adminMovieYoutube').value = m.youtube_trailer_url;
  document.getElementById('adminMovieSynopsis').value = m.synopsis;
  document.getElementById('adminMovieStoryline').value = m.storyline || '';
  document.getElementById('adminMovieScript').value = m.script_excerpt || '';
  setFeedback('adminMovieFeedback', '');
  openModal('adminMovieModal');
};

document.getElementById('adminMovieForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const editId = document.getElementById('adminEditMovieId').value;
  const body = {
    title: document.getElementById('adminMovieTitle').value,
    cast_info: document.getElementById('adminMovieCast').value,
    genre: document.getElementById('adminMovieGenre').value,
    duration_mins: Number(document.getElementById('adminMovieDuration').value),
    release_year: Number(document.getElementById('adminMovieYear').value),
    thumbnail_url: document.getElementById('adminMovieThumb').value,
    youtube_trailer_url: document.getElementById('adminMovieYoutube').value,
    synopsis: document.getElementById('adminMovieSynopsis').value,
    storyline: document.getElementById('adminMovieStoryline').value,
    script_excerpt: document.getElementById('adminMovieScript').value
  };
  try {
    await apiFetch(editId ? `/api/admin/movies/${editId}` : '/api/admin/movies', {
      method: editId ? 'PUT' : 'POST',
      body: JSON.stringify(body)
    });
    closeModal('adminMovieModal');
    await loadMovies();
    loadAdminPanel();
  } catch (err) {
    setFeedback('adminMovieFeedback', err.message, true);
  }
});

window.__delMovie = async (id) => {
  if (!confirm('Delete this movie and its showtimes?')) return;
  try {
    await apiFetch(`/api/admin/movies/${id}`, { method: 'DELETE' });
    await loadMovies();
    loadAdminPanel();
  } catch (err) {
    alert(err.message);
  }
};

window.__cancelBooking = async (id) => {
  if (!confirm('Cancel this booking and free the seat?')) return;
  try {
    await apiFetch(`/api/admin/bookings/${id}`, { method: 'DELETE' });
    await loadMovies();
    loadAdminPanel();
  } catch (err) {
    alert(err.message);
  }
};

// Init
syncAuthUI();
loadMovies();

// ---------- Cinema Halls & Nearest Hall Locator ----------
async function loadHallsAndCities() {
  try {
    const data = await apiFetch('/api/halls');
    const select = document.getElementById('cityFilterSelect');
    const current = select.value;
    select.innerHTML = '<option value="ALL">All Cities</option>' +
      data.cities.map((c) => `<option value="${c}">${c}</option>`).join('');
    if (current) select.value = current;
    renderHallsPanel(data.halls, false);
  } catch (err) {
    console.warn('Halls load failed:', err.message);
  }
}

function renderHallsPanel(halls, isNearestRanked = false) {
  const panel = document.getElementById('nearestHallsPanel');
  if (!halls || halls.length === 0) {
    panel.innerHTML = '<p class="muted">No cinema halls found for this city.</p>';
    return;
  }
  panel.innerHTML = halls.map((h, idx) => `
    <div class="hall-card ${isNearestRanked && idx === 0 ? 'nearest-highlight' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
        <strong>${h.hall_name}</strong>
        ${isNearestRanked && idx === 0 ? '<span class="badge badge-active">NEAREST</span>' : `<span class="badge badge-admin">${h.city_name}</span>`}
      </div>
      <div class="muted">${h.location_address}</div>
      ${h.distance_km !== undefined ? `<div class="hall-distance">${h.distance_km} km away</div>` : ''}
      <a href="${h.maps_url}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" style="margin-top:0.3rem">
        Open in Google Maps &#8599;
      </a>
    </div>
  `).join('');
}

document.getElementById('cityFilterSelect').addEventListener('change', async (e) => {
  const city = e.target.value;
  await loadMovies(city);
  const data = await apiFetch(`/api/halls?city=${encodeURIComponent(city)}`);
  renderHallsPanel(data.halls, false);
  document.getElementById('nearestHallSummary').textContent =
    city === 'ALL' ? 'Showing all cities' : `Filtered by city: ${city} (${data.halls.length} hall(s))`;
});

document.getElementById('toggleHallsBtn').addEventListener('click', () => {
  document.getElementById('nearestHallsPanel').classList.toggle('hidden');
});

document.getElementById('findNearestHallBtn').addEventListener('click', () => {
  const summary = document.getElementById('nearestHallSummary');
  const city = document.getElementById('cityFilterSelect').value;

  const fetchNearest = async (lat, lng, label) => {
    try {
      const data = await apiFetch(`/api/halls/nearest?lat=${lat}&lng=${lng}&city=${encodeURIComponent(city)}`);
      document.getElementById('nearestHallsPanel').classList.remove('hidden');
      renderHallsPanel(data.halls, true);
      if (data.nearestHall) {
        summary.textContent = `Nearest (${label}): ${data.nearestHall.hall_name}, ${data.nearestHall.city_name} (${data.nearestHall.distance_km} km)`;
      }
    } catch (err) {
      summary.textContent = err.message;
    }
  };

  if (navigator.geolocation) {
    summary.textContent = 'Detecting your GPS location...';
    navigator.geolocation.getCurrentPosition(
      (pos) => fetchNearest(pos.coords.latitude, pos.coords.longitude, 'GPS'),
      () => {
        // Fallback to Kolkata center if GPS denied on localhost
        fetchNearest(22.5726, 88.3639, 'Default Kolkata');
      },
      { timeout: 6000 }
    );
  } else {
    fetchNearest(22.5726, 88.3639, 'Default Kolkata');
  }
});

// ---------- Storyline, Script & Google Real-Time Data Modal ----------
let activeStoryMovie = null;

function openStoryModal(movieId) {
  const m = state.movies.find((x) => x.id === movieId);
  if (!m) return;
  activeStoryMovie = m;
  document.getElementById('storyModalTitle').textContent = `${m.title} (${m.release_year})`;
  document.getElementById('storyModalMeta').textContent = `${m.genre} • ${m.duration_mins} mins • ${m.cast_info}`;
  document.getElementById('storylineContent').textContent = m.storyline || m.synopsis;
  document.getElementById('scriptContent').textContent = m.script_excerpt || 'Script excerpt not available.';

  // Reset to Storyline tab
  document.querySelectorAll('[data-story-tab]').forEach((t) => t.classList.toggle('active', t.dataset.storyTab === 'storyline'));
  document.getElementById('storylineTab').classList.remove('hidden');
  document.getElementById('scriptTab').classList.add('hidden');
  document.getElementById('googleLiveTab').classList.add('hidden');

  openModal('storyModal');
}

document.querySelectorAll('[data-story-tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('[data-story-tab]').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const target = tab.dataset.storyTab;
    document.getElementById('storylineTab').classList.toggle('hidden', target !== 'storyline');
    document.getElementById('scriptTab').classList.toggle('hidden', target !== 'script');
    document.getElementById('googleLiveTab').classList.toggle('hidden', target !== 'google');
    if (target === 'google' && activeStoryMovie) {
      loadGoogleLiveData(activeStoryMovie.id);
    }
  });
});

document.getElementById('refreshGoogleLiveBtn').addEventListener('click', () => {
  if (activeStoryMovie) loadGoogleLiveData(activeStoryMovie.id);
});

async function loadGoogleLiveData(movieId) {
  const meta = document.getElementById('googleLiveMeta');
  const box = document.getElementById('googleLiveContent');
  meta.textContent = 'Fetching real-time Google News & info...';
  box.innerHTML = '<p class="muted">Loading live updates...</p>';

  try {
    const data = await apiFetch(`/api/movies/${movieId}/google-live`);
    meta.textContent = `Status: ${data.liveStatus} • Updated: ${new Date(data.fetchedAt).toLocaleTimeString()}`;

    let html = `
      <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.4rem">
        <a href="${data.googleSearchUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Open Live Google Search &#8599;</a>
        <a href="${data.googleReviewsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Google Reviews &amp; Box Office &#8599;</a>
      </div>
    `;

    if (data.wikiSummary) {
      html += `
        <div class="live-news-card">
          <strong style="color:var(--gold)">Live Overview (${data.wikiSummary.title})</strong>
          <p class="muted" style="color:var(--text)">${data.wikiSummary.extract}</p>
          ${data.wikiSummary.url ? `<a href="${data.wikiSummary.url}" target="_blank" rel="noopener noreferrer">Read full article &#8599;</a>` : ''}
        </div>
      `;
    }

    if (data.news && data.news.length > 0) {
      html += data.news.map((n) => `
        <div class="live-news-card">
          <a href="${n.link}" target="_blank" rel="noopener noreferrer">${n.title} &#8599;</a>
          <small class="muted">${n.source} &bull; ${n.pubDate ? new Date(n.pubDate).toLocaleString() : 'Live'}</small>
        </div>
      `).join('');
    } else {
      html += '<p class="muted">No live RSS headlines returned right now (check internet connection or use the Google Search button above).</p>';
    }

    box.innerHTML = html;
  } catch (err) {
    meta.textContent = 'Error loading live data';
    box.innerHTML = `<p class="feedback error">${err.message}</p>`;
  }
}

loadHallsAndCities();

document.getElementById('movieSearchInput')?.addEventListener('input', () => renderMovies());
