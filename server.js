require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const { XMLParser } = require('fast-xml-parser');

const app = express();
const PORT = process.env.PORT || 3000;
const TMDB_KEY = process.env.TMDB_API_KEY;

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

// Parse incoming JSON bodies for POST / PATCH requests
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ===== Helper: Call TMDB API (works with both v3 API Key & v4 Bearer Token) =====
async function fetchTMDB(endpoint, params = {}) {
  if (!TMDB_KEY || TMDB_KEY.includes('paste_your')) {
    throw new Error('TMDB_API_KEY is missing in your .env file.');
  }

  const url = new URL(`https://api.themoviedb.org/3${endpoint}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  const headers = { Accept: 'application/json' };
  // Long tokens (>40 chars) are v4 Read Access Tokens; shorter ones are v3 API keys
  if (TMDB_KEY.length > 40) {
    headers.Authorization = `Bearer ${TMDB_KEY}`;
  } else {
    url.searchParams.set('api_key', TMDB_KEY);
  }

  const response = await fetch(url.toString(), { headers });
  if (!response.ok) {
    throw new Error(`TMDB responded with status ${response.status}`);
  }
  return response.json();
}

function formatMovieCard(m) {
  return {
    tmdbId: m.id,
    title: m.title,
    year: m.release_date ? m.release_date.slice(0, 4) : '—',
    overview: m.overview || 'No synopsis available.',
    poster: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : null,
    rating: m.vote_average ? Number((m.vote_average / 2).toFixed(1)) : null
  };
}

// ===== Helper: Local JSON Database (data/db.json) =====
async function readDB() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return { entries: [] };
  }
}

async function writeDB(data) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

// ===== 1. TMDB Endpoints (Trending, Search, Full Movie Details) =====
app.get('/api/movies/trending', async (req, res) => {
  try {
    const data = await fetchTMDB('/trending/movie/week');
    res.json({ results: (data.results || []).slice(0, 16).map(formatMovieCard) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/movies/search', async (req, res) => {
  const q = req.query.q;
  if (!q || !q.trim()) {
    return res.status(400).json({ error: 'Provide a search query (?q=...)' });
  }

  try {
    const data = await fetchTMDB('/search/movie', { query: q.trim(), include_adult: 'false' });
    res.json({ results: (data.results || []).slice(0, 16).map(formatMovieCard) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/movies/:id', async (req, res) => {
  try {
    const movie = await fetchTMDB(`/movie/${encodeURIComponent(req.params.id)}`, {
      append_to_response: 'credits'
    });

    const directors = (movie.credits?.crew || [])
      .filter((person) => person.job === 'Director')
      .map((p) => p.name);

    const cast = (movie.credits?.cast || []).slice(0, 8).map((actor) => ({
      name: actor.name,
      character: actor.character
    }));

    res.json({
      tmdbId: movie.id,
      title: movie.title,
      tagline: movie.tagline || '',
      year: movie.release_date ? movie.release_date.slice(0, 4) : '—',
      runtime: movie.runtime || null,
      genres: (movie.genres || []).map((g) => g.name),
      overview: movie.overview || 'No synopsis available.',
      poster: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
      backdrop: movie.backdrop_path ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}` : null,
      tmdbScore: movie.vote_average ? Number((movie.vote_average / 2).toFixed(1)) : null,
      directors,
      cast
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== 2. Letterboxd Public RSS Importer =====
app.get('/api/letterboxd/:username', async (req, res) => {
  const username = req.params.username.trim().replace(/^@/, '');
  if (!username) {
    return res.status(400).json({ error: 'Provide a Letterboxd username.' });
  }

  try {
    const rssUrl = `https://letterboxd.com/${encodeURIComponent(username)}/rss/`;
    const response = await fetch(rssUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CineBoxdLearningApp/1.0)'
      }
    });

    if (response.status === 404) {
      return res.status(404).json({ error: `Letterboxd user "${username}" not found.` });
    }
    if (!response.ok) {
      throw new Error(`Letterboxd RSS returned status ${response.status}`);
    }

    const xml = await response.text();
    const parser = new XMLParser({ ignoreAttributes: false });
    const parsed = parser.parse(xml);

    const rawItems = parsed?.rss?.channel?.item;
    const items = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

    const cleaned = items
      .filter((item) => item['letterboxd:filmTitle'])
      .map((item) => {
        const desc = typeof item.description === 'string' ? item.description : '';
        const imgMatch = desc.match(/<img[^>]+src="([^"]+)"/i);
        // Strip HTML tags from description to get plain review text
        const plainReview = desc
          .replace(/<p>\s*<img[^>]*>\s*<\/p>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

        return {
          title: String(item['letterboxd:filmTitle']),
          year: item['letterboxd:filmYear'] ? String(item['letterboxd:filmYear']) : '—',
          rating: item['letterboxd:memberRating'] ? Number(item['letterboxd:memberRating']) : null,
          watchedDate: item['letterboxd:watchedDate'] || null,
          rewatch: item['letterboxd:rewatch'] === 'Yes',
          tmdbId: item['tmdb:movieId'] ? Number(item['tmdb:movieId']) : null,
          poster: imgMatch ? imgMatch[1] : null,
          review: plainReview && !plainReview.startsWith('Watched on ') ? plainReview : '',
          link: item.link || ''
        };
      });

    res.json({ username, count: cleaned.length, items: cleaned });
  } catch (err) {
    console.error('Letterboxd RSS error:', err);
    res.status(500).json({ error: 'Could not load Letterboxd RSS feed.' });
  }
});

// ===== 3. Personal Library CRUD API (Watchlist, Watched, Ratings, Reviews) =====
app.get('/api/library', async (req, res) => {
  const db = await readDB();
  const { status } = req.query;
  let entries = db.entries;
  if (status) {
    entries = entries.filter((e) => e.status === status);
  }
  entries.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  res.json({ count: entries.length, entries });
});

app.post('/api/library', async (req, res) => {
  const { tmdbId, title, year, poster, status, rating, review, watchedDate } = req.body;
  if (!tmdbId || !title || !['watched', 'watchlist'].includes(status)) {
    return res.status(400).json({ error: 'tmdbId, title, and valid status are required.' });
  }

  const db = await readDB();
  const existingIndex = db.entries.findIndex((e) => Number(e.tmdbId) === Number(tmdbId));
  const now = new Date().toISOString();

  if (existingIndex !== -1) {
    db.entries[existingIndex] = {
      ...db.entries[existingIndex],
      status,
      rating: status === 'watched' ? (rating ?? db.entries[existingIndex].rating) : null,
      review: review ?? db.entries[existingIndex].review,
      watchedDate: watchedDate || db.entries[existingIndex].watchedDate || now.slice(0, 10),
      updatedAt: now
    };
    await writeDB(db);
    return res.json({ entry: db.entries[existingIndex] });
  }

  const newEntry = {
    id: crypto.randomUUID(),
    tmdbId: Number(tmdbId),
    title,
    year: year || '—',
    poster: poster || null,
    status,
    rating: status === 'watched' && rating ? Number(rating) : null,
    review: review || '',
    watchedDate: status === 'watched' ? watchedDate || now.slice(0, 10) : null,
    updatedAt: now
  };

  db.entries.push(newEntry);
  await writeDB(db);
  res.status(201).json({ entry: newEntry });
});

app.patch('/api/library/:id', async (req, res) => {
  const db = await readDB();
  const index = db.entries.findIndex((e) => e.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: 'Entry not found.' });
  }

  const current = db.entries[index];
  const { status, rating, review, watchedDate } = req.body;

  db.entries[index] = {
    ...current,
    status: status || current.status,
    rating: rating !== undefined ? rating : current.rating,
    review: review !== undefined ? review : current.review,
    watchedDate: watchedDate !== undefined ? watchedDate : current.watchedDate,
    updatedAt: new Date().toISOString()
  };

  await writeDB(db);
  res.json({ entry: db.entries[index] });
});

app.delete('/api/library/:id', async (req, res) => {
  const db = await readDB();
  const filtered = db.entries.filter((e) => e.id !== req.params.id);
  if (filtered.length === db.entries.length) {
    return res.status(404).json({ error: 'Entry not found.' });
  }
  db.entries = filtered;
  await writeDB(db);
  res.json({ deleted: true });
});

app.listen(PORT, () => {
  console.log(`CineBoxd running at http://localhost:${PORT}`);
});