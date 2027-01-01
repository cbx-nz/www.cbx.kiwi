import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { get } from '@vercel/global-config';
import fallbackCopy from './fallback.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const useFallbackConfig = false;
const configCacheTtlMs = 60_000;
const configCache = new Map();
const pendingConfigReads = new Map();

async function getCachedConfig(lang) {
  const cached = configCache.get(lang);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const pending = pendingConfigReads.get(lang);
  if (pending) return pending;

  const request = get(lang)
    .then((value) => {
      configCache.set(lang, {
        value,
        expiresAt: Date.now() + configCacheTtlMs,
      });
      return value;
    })
    .finally(() => pendingConfigReads.delete(lang));

  pendingConfigReads.set(lang, request);
  return request;
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));

app.use(async (req, res, next) => {
  const lang = req.path.split('/')[1] || 'en';

  if (useFallbackConfig) {
    res.locals.langData = fallbackCopy[lang] || fallbackCopy.en;
    res.locals.lang = fallbackCopy[lang] ? lang : 'en';
  } else {
    try {
      const langData = (await getCachedConfig(lang)) || (await getCachedConfig('en'));
      res.locals.langData = langData || fallbackCopy[lang] || fallbackCopy.en;
      res.locals.lang = langData ? lang : 'en';
    } catch (err) {
      console.error('Global Config read failed, using fallback:', err);
      res.locals.langData = fallbackCopy[lang] || fallbackCopy.en;
      res.locals.lang = 'en';
    }
  }

  res.locals.root =
    res.locals.langData.root || fallbackCopy[lang]?.root || fallbackCopy.en.root;
  next();
});

app.get('/{:lang}{/:page}', (req, res) => {
  const isRedirectPage = req.params.lang === 'r';
  const page = isRedirectPage
    ? req.params.page
    : req.params.page ||
      (res.locals.langData[req.params.lang] ? req.params.lang : 'home');
  const t = res.locals.langData[page];

  if (!t) return res.status(404).send('Page not found');

  if (isRedirectPage) {
    try {
      const destination = new URL(t.url);
      if (!['http:', 'https:'].includes(destination.protocol)) {
        return res.status(500).send('Invalid redirect destination');
      }
    } catch {
      return res.status(500).send('Invalid redirect destination');
    }
  }

  res.render(isRedirectPage ? 'r' : page, {
    t,
    lang: isRedirectPage ? 'en' : res.locals.lang,
  });
});

export default app;