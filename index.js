import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { get } from '@vercel/global-config';
import fallbackCopy from './fallback.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(async (req, res, next) => {
  const lang = req.path.split('/')[1] || 'en';

  try {
    const langData = (await get(lang)) || (await get('en'));
    res.locals.langData = langData || fallbackCopy[lang] || fallbackCopy.en;
    res.locals.lang = langData ? lang : 'en';
  } catch (err) {
    console.error('Global Config read failed, using fallback:', err);
    res.locals.langData = fallbackCopy[lang] || fallbackCopy.en;
    res.locals.lang = 'en';
  }
  next();
});

app.get('/{:lang}{/:page}', (req, res) => {
  const page = req.params.page || 'home';
  const t = res.locals.langData[page];

  if (!t) return res.status(404).send('Page not found');

  res.render(page, { t, lang: res.locals.lang });
});

export default app;