import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { get, digest } from '@vercel/global-config';
import fallbackCopy from './fallback.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const useFallbackConfig = false;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('view cache', true);

app.use(express.static(path.join(__dirname, 'public')));

let renderCache = {
  digest: null,
  html: new Map(), 
};

app.use(async (req, res, next) => {
  const lang = req.path.split('/')[1] || 'en';

  if (useFallbackConfig) {
    res.locals.langData = fallbackCopy[lang] || fallbackCopy.en;
    res.locals.lang = fallbackCopy[lang] ? lang : 'en';
    res.locals.configDigest = 'fallback';
  } else {
    try {
      const currentDigest = await digest();

      if (currentDigest !== renderCache.digest) {
        renderCache = { digest: currentDigest, html: new Map() };
      }

      res.locals.configDigest = currentDigest;

      const langData = (await get(lang)) || (await get('en'));
      res.locals.langData = langData || fallbackCopy[lang] || fallbackCopy.en;
      res.locals.lang = langData ? lang : 'en';
    } catch (err) {
      console.error('Global Config read failed, using fallback:', err);
      res.locals.langData = fallbackCopy[lang] || fallbackCopy.en;
      res.locals.lang = 'en';
      res.locals.configDigest = 'fallback-error';
    }
  }

  res.locals.root =
    res.locals.langData.root || fallbackCopy[lang]?.root || fallbackCopy.en.root;
  next();
});

app.get('/{:lang}{/:page}', (req, res) => {
  const page =
    req.params.page ||
    (res.locals.langData[req.params.lang] ? req.params.lang : 'home');
  const t = res.locals.langData[page];

  if (!t) return res.status(404).send('Page not found');

  const cacheKey = `${res.locals.lang}:${page}`;

  res.setHeader('CDN-Cache-Control', 'max-age=10, stale-while-revalidate=60');

  if (renderCache.html.has(cacheKey)) {
    return res.send(renderCache.html.get(cacheKey));
  }

  res.render(page, { t, lang: res.locals.lang }, (err, html) => {
    if (err) {
      console.error('EJS render error:', err);
      return res.status(500).send('Render error');
    }
    renderCache.html.set(cacheKey, html);
    res.send(html);
  });
});

export default app;