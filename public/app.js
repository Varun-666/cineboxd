const tabBtns = document.querySelectorAll('.tab-btn');
const sections = {
  discover: document.getElementById('tab-discover'),
  diary: document.getElementById('tab-diary'),
  watchlist: document.getElementById('tab-watchlist'),
  letterboxd: document.getElementById('tab-letterboxd')
};

const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const discoverTitle = document.getElementById('discover-title');
const moviesGrid = document.getElementById('movies-grid');

const diaryList = document.getElementById('diary-list');
const watchlistGrid = document.getElementById('watchlist-grid');
const diaryCount = document.getElementById('diary-count');
const watchlistCount = document.getElementById('watchlist-count');

const rssForm = document.getElementById('rss-form');
const rssUsername = document.getElementById('rss-username');
const rssStatus = document.getElementById('rss-status');
const rssList = document.getElementById('rss-list');

// Modal elements
const modal = document.getElementById('movie-modal');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalClose = document.getElementById('modal-close');
const modalHero = document.getElementById('modal-backdrop-img');
const modalPoster = document.getElementById('modal-poster');
const modalTitle = document.getElementById('modal-title');
const modalSub = document.getElementById('modal-sub');
const modalGenres = document.getElementById('modal-genres');
const modalOverview = document.getElementById('modal-overview');
const modalCrew = document.getElementById('modal-crew');
const modalCast = document.getElementById('modal-cast');

const btnWatchlist = document.getElementById('btn-watchlist');
const btnRemove = document.getElementById('btn-remove');
const logForm = document.getElementById('log-form');
const logRating = document.getElementById('log-rating');
const logDate = document.getElementById('log-date');
const logReview = document.getElementById('log-review');

let libraryEntries = [];
let activeMovie = null;

function formatStars(rating) {
  if (!rating) return '';
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5 ? '½' : '';
  return '★'.repeat(full) + half;
}

/* ===== Navigation & Tabs ===== */
function switchTab(name) {
  tabBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === name));
  Object.entries(sections).forEach(([key, el]) => el.classList.toggle('hidden', key !== name));
}

tabBtns.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.getElementById('brand-btn').addEventListener('click', () => {
  switchTab('discover');
  loadTrending();
});

/* ===== Load Library (Watched + Watchlist) ===== */
async function refreshLibrary() {
  const res = await fetch('/api/library');
  const data = await res.json();
  libraryEntries = data.entries || [];

  const watched = libraryEntries.filter((e) => e.status === 'watched');
  const watchlist = libraryEntries.filter((e) => e.status === 'watchlist');

  diaryCount.textContent = watched.length;
  watchlistCount.textContent = watchlist.length;

  renderDiary(watched);
  renderPosterGrid(watchlistGrid, watchlist, true);
}

function findInLibrary(tmdbId) {
  return libraryEntries.find((e) => Number(e.tmdbId) === Number(tmdbId));
}

/* ===== Discover & Search Movies ===== */
async function loadTrending() {
  discoverTitle.textContent = 'Trending This Week';
  moviesGrid.innerHTML = '<p class="muted">Loading movies...</p>';
  const res = await fetch('/api/movies/trending');
  const data = await res.json();
  if (!res.ok) {
    moviesGrid.innerHTML = `<p class="muted">Error: ${data.error}</p>`;
    return;
  }
  renderPosterGrid(moviesGrid, data.results);
}

searchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return;

  switchTab('discover');
  discoverTitle.textContent = `Search Results for "${q}"`;
  moviesGrid.innerHTML = '<p class="muted">Searching TMDB...</p>';

  const res = await fetch(`/api/movies/search?q=${encodeURIComponent(q)}`);
  const data = await res.json();
  if (!res.ok) {
    moviesGrid.innerHTML = `<p class="muted">Error: ${data.error}</p>`;
    return;
  }
  if (data.results.length === 0) {
    moviesGrid.innerHTML = '<p class="muted">No movies found.</p>';
    return;
  }
  renderPosterGrid(moviesGrid, data.results);
});

function renderPosterGrid(container, movies, isLibrary = false) {
  container.innerHTML = '';
  if (movies.length === 0) {
    container.innerHTML = `<p class="muted">${isLibrary ? 'Your watchlist is empty.' : 'No movies to show.'}</p>`;
    return;
  }

  movies.forEach((movie) => {
    const card = document.createElement('div');
    card.className = 'poster-card';
    card.addEventListener('click', () => openMovieModal(movie.tmdbId));

    const libEntry = findInLibrary(movie.tmdbId);
    if (libEntry) {
      const badge = document.createElement('span');
      badge.className = 'badge-corner';
      badge.textContent = libEntry.status === 'watched' ? (formatStars(libEntry.rating) || '✓ Watched') : 'Watchlist';
      card.appendChild(badge);
    }

    if (movie.poster) {
      const img = document.createElement('img');
      img.src = movie.poster;
      img.alt = movie.title;
      card.appendChild(img);
    } else {
      const ph = document.createElement('div');
      ph.className = 'poster-placeholder';
      ph.textContent = movie.title;
      card.appendChild(ph);
    }

    const meta = document.createElement('div');
    meta.className = 'poster-meta';

    const title = document.createElement('div');
    title.className = 'poster-title';
    title.textContent = movie.title;

    const sub = document.createElement('div');
    sub.className = 'poster-sub';
    const yearSpan = document.createElement('span');
    yearSpan.textContent = movie.year;
    sub.appendChild(yearSpan);

    if (movie.rating) {
      const rateSpan = document.createElement('span');
      rateSpan.className = 'stars';
      rateSpan.textContent = `★ ${movie.rating}`;
      sub.appendChild(rateSpan);
    }

    meta.appendChild(title);
    meta.appendChild(sub);
    card.appendChild(meta);
    container.appendChild(card);
  });
}

/* ===== Render Diary ===== */
function renderDiary(entries) {
  diaryList.innerHTML = '';
  if (entries.length === 0) {
    diaryList.innerHTML = '<p class="muted">No films logged yet. Click any movie to log & rate it!</p>';
    return;
  }

  entries.forEach((entry) => {
    const row = document.createElement('div');
    row.className = 'diary-row';

    if (entry.poster) {
      const img = document.createElement('img');
      img.src = entry.poster;
      img.alt = entry.title;
      row.appendChild(img);
    }

    const info = document.createElement('div');
    info.className = 'diary-info';

    const title = document.createElement('div');
    title.className = 'diary-title';
    title.textContent = `${entry.title} (${entry.year})`;

    const meta = document.createElement('div');
    meta.className = 'diary-meta';
    if (entry.rating) {
      const stars = document.createElement('span');
      stars.className = 'stars';
      stars.textContent = formatStars(entry.rating);
      meta.appendChild(stars);
    }
    if (entry.watchedDate) {
      const dateSpan = document.createElement('span');
      dateSpan.textContent = `Watched ${entry.watchedDate}`;
      meta.appendChild(dateSpan);
    }

    const review = document.createElement('p');
    review.className = 'diary-review';
    review.textContent = entry.review || '';

    info.appendChild(title);
    info.appendChild(meta);
    if (entry.review) info.appendChild(review);

    const actions = document.createElement('div');
    actions.className = 'diary-actions';

    const editBtn = document.createElement('button');
    editBtn.className = 'btn-ghost';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => openMovieModal(entry.tmdbId));

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-danger';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => deleteEntry(entry.id));

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    row.appendChild(info);
    row.appendChild(actions);
    diaryList.appendChild(row);
  });
}

/* ===== Letterboxd RSS Importer ===== */
rssForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const user = rssUsername.value.trim();
  if (!user) return;

  rssStatus.textContent = `Fetching @${user}'s Letterboxd RSS feed...`;
  rssList.innerHTML = '';

  try {
    const res = await fetch(`/api/letterboxd/${encodeURIComponent(user)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load RSS');

    rssStatus.textContent = `Loaded ${data.count} recent entries from @${data.username}`;

    if (data.items.length === 0) {
      rssList.innerHTML = '<p class="muted">No film entries found in this feed.</p>';
      return;
    }

    data.items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'diary-row';

      if (item.poster) {
        const img = document.createElement('img');
        img.src = item.poster;
        img.alt = item.title;
        row.appendChild(img);
      }

      const info = document.createElement('div');
      info.className = 'diary-info';

      const title = document.createElement('div');
      title.className = 'diary-title';
      title.textContent = `${item.title} (${item.year})`;

      const meta = document.createElement('div');
      meta.className = 'diary-meta';
      if (item.rating) {
        const stars = document.createElement('span');
        stars.className = 'stars';
        stars.textContent = formatStars(item.rating);
        meta.appendChild(stars);
      }
      if (item.watchedDate) {
        const d = document.createElement('span');
        d.textContent = `Watched ${item.watchedDate}`;
        meta.appendChild(d);
      }

      const review = document.createElement('p');
      review.className = 'diary-review';
      review.textContent = item.review;

      info.appendChild(title);
      info.appendChild(meta);
      if (item.review) info.appendChild(review);

      const actions = document.createElement('div');
      actions.className = 'diary-actions';

      if (item.tmdbId) {
        const importBtn = document.createElement('button');
        importBtn.className = 'btn-green';
        importBtn.textContent = 'Import to My Diary';
        importBtn.addEventListener('click', async () => {
          await saveToLibrary({
            tmdbId: item.tmdbId,
            title: item.title,
            year: item.year,
            poster: item.poster,
            status: 'watched',
            rating: item.rating,
            review: item.review,
            watchedDate: item.watchedDate
          });
          importBtn.textContent = 'Imported ✓';
          importBtn.disabled = true;
        });
        actions.appendChild(importBtn);
      }

      row.appendChild(info);
      row.appendChild(actions);
      rssList.appendChild(row);
    });
  } catch (err) {
    rssStatus.textContent = `Error: ${err.message}`;
  }
});

/* ===== Movie Modal & CRUD Actions ===== */
async function openMovieModal(tmdbId) {
  const res = await fetch(`/api/movies/${encodeURIComponent(tmdbId)}`);
  const movie = await res.json();
  if (!res.ok) return alert(movie.error || 'Could not load film details');

  activeMovie = movie;
  modalHero.style.backgroundImage = movie.backdrop ? `url(${movie.backdrop})` : 'none';
  modalPoster.src = movie.poster || '';
  modalPoster.classList.toggle('hidden', !movie.poster);
  modalTitle.textContent = `${movie.title} (${movie.year})`;
  modalSub.textContent = [
    movie.runtime ? `${movie.runtime} min` : null,
    movie.tmdbScore ? `TMDB ★ ${movie.tmdbScore}/5` : null
  ]
    .filter(Boolean)
    .join(' • ');

  modalGenres.innerHTML = '';
  movie.genres.forEach((g) => {
    const tag = document.createElement('span');
    tag.className = 'genre-tag';
    tag.textContent = g;
    modalGenres.appendChild(tag);
  });

  modalOverview.textContent = movie.overview;
  modalCrew.textContent = movie.directors.length ? `Directed by ${movie.directors.join(', ')}` : '';
  modalCast.textContent = movie.cast.length
    ? `Starring: ${movie.cast.map((c) => c.name).join(', ')}`
    : '';

  // Pre-fill existing diary/watchlist data if saved
  const existing = findInLibrary(movie.tmdbId);
  btnRemove.classList.toggle('hidden', !existing);
  btnWatchlist.textContent = existing?.status === 'watchlist' ? '✓ In Watchlist' : '+ Watchlist';

  logRating.value = existing?.rating ? String(existing.rating) : '';
  logDate.value = existing?.watchedDate || new Date().toISOString().slice(0, 10);
  logReview.value = existing?.review || '';

  modal.classList.remove('hidden');
}

function closeModal() {
  modal.classList.add('hidden');
  activeMovie = null;
}

modalClose.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', closeModal);

async function saveToLibrary(payload) {
  await fetch('/api/library', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  await refreshLibrary();
}

async function deleteEntry(id) {
  await fetch(`/api/library/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await refreshLibrary();
}

btnWatchlist.addEventListener('click', async () => {
  if (!activeMovie) return;
  await saveToLibrary({
    tmdbId: activeMovie.tmdbId,
    title: activeMovie.title,
    year: activeMovie.year,
    poster: activeMovie.poster,
    status: 'watchlist'
  });
  closeModal();
});

btnRemove.addEventListener('click', async () => {
  if (!activeMovie) return;
  const existing = findInLibrary(activeMovie.tmdbId);
  if (existing) {
    await deleteEntry(existing.id);
  }
  closeModal();
});

logForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!activeMovie) return;
  await saveToLibrary({
    tmdbId: activeMovie.tmdbId,
    title: activeMovie.title,
    year: activeMovie.year,
    poster: activeMovie.poster,
    status: 'watched',
    rating: logRating.value ? Number(logRating.value) : null,
    watchedDate: logDate.value || null,
    review: logReview.value.trim()
  });
  closeModal();
});

/* ===== Initialize App ===== */
(async function init() {
  await refreshLibrary();
  await loadTrending();
})();