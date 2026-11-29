import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const dist = resolve('dist');
const read = (name) => readFileSync(resolve(dist, name), 'utf8');
const menuIds = [
  '1hQtGVg2_PObyspC257jJXZEzRhlsPvPB',
  '1LzRrm82oe7Vpv4HYkn-FJ4haHvLDzsjA',
  '1qCiwczPa95gq5gEGBsM1IMCdO4KlREXV',
  '1u6ZBHdsba8s25tFmrd4q3hnHbIrCjOqE',
  '1rYeSUWd8Tha_-h-Y-QTAlaONy2tMpYe4',
];

for (const route of ['menu/index.html', 'listini/index.html']) {
  test(`${route} keeps the five direct menu links usable without JavaScript or an iframe`, () => {
    const html = read(route);
    assert.equal((html.match(/class="menu-button"/g) || []).length, 5);
    for (const id of menuIds) assert.ok(html.includes(id));
    assert.doesNotMatch(html, /<iframe|http-equiv="refresh"/i);
    assert.match(html, /<h1\b/);
    assert.match(html, /name="robots" content="noindex, follow"/);
  });
}

for (const route of ['', 'en/']) {
  test(`${route} has consistent bilingual metadata and valid business data`, () => {
    const html = read(`${route}index.html`);
    assert.match(html, new RegExp(`<html lang="${route === 'en/' ? 'en' : 'it'}"`));
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    assert.ok(html.includes(`rel="canonical" href="https://thourazpub.it/${route}"`));
    assert.ok(html.includes(`property="og:url" content="https://thourazpub.it/${route}"`));
    for (const [lang, path] of [['it',''],['en','en/'],['x-default','']]) {
      assert.ok(html.includes(`hreflang="${lang}" href="https://thourazpub.it/${path}"`));
    }
    assert.doesNotMatch(html, /name="robots" content="noindex/);
    assert.ok(html.includes('/fonts/montserrat-latin-variable.woff2'));
    assert.doesNotMatch(html, /fonts\.googleapis\.com/);
    assert.ok(existsSync(resolve(dist, 'fonts/montserrat-latin-variable.woff2')));
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1]);
    assert.equal(schema['@type'], 'BarOrPub');
    assert.equal(schema.url, 'https://thourazpub.it/');
    assert.equal(schema.hasMenu, undefined);
    assert.equal(schema.openingHoursSpecification[0].closes, '04:00');
    assert.equal(schema.openingHoursSpecification[0].dayOfWeek.length, 7);
    const whatsapp = new URL(html.match(/href="(https:\/\/wa.me\/[^\"]+)"/)[1].replaceAll('&amp;', '&'));
    assert.equal(whatsapp.pathname, '/393488889533');
    assert.equal(whatsapp.searchParams.get('text'), 'Ciao, vorrei prenotare un tavolo al Thouraz Pub.');
    for (const image of html.matchAll(/<img\b[^>]*>/g)) {
      assert.match(image[0], /\balt="[^"]+"/);
      assert.match(image[0], /\bwidth="\d+"/);
      assert.match(image[0], /\bheight="\d+"/);
      const src = image[0].match(/\bsrc="([^"]+)"/)[1];
      assert.ok(existsSync(resolve(dist, `.${src}`)), `Missing built image: ${src}`);
    }
  });
}

test('legacy public URLs and custom domain survive the Astro build', () => {
  assert.equal(read('CNAME').trim(), 'thourazpub.it');
  for (const filename of ['come-funziona.html','TESTOrario1.pdf','TESTOrario2.pdf','TESTOrario3.pdf']) {
    assert.ok(existsSync(resolve(dist, filename)), `Missing live legacy URL: /${filename}`);
  }
});

test('sitemap and robots support indexing the homepages and reading menu noindex', () => {
  const sitemap = read('sitemap.xml');
  assert.match(sitemap, /<loc>https:\/\/thourazpub.it\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/thourazpub.it\/en\/<\/loc>/);
  assert.doesNotMatch(sitemap, /<loc>[^<]*\/(menu|listini)/);
  const robots = read('robots.txt');
  assert.doesNotMatch(robots, /^Disallow:\s*\/(menu|listini)/m);
  assert.match(robots, /Sitemap: https:\/\/thourazpub.it\/sitemap.xml/);
});


test('the old homepage address redirects to the public homepage without JavaScript', () => {
  const html = read('home/index.html');
  assert.match(html, /http-equiv="refresh" content="0;url=\/"/);
  assert.ok(html.includes('rel="canonical" href="https://thourazpub.it/"'));
  assert.match(html, /<a href="\/">/);
  assert.match(html, /name="robots" content="noindex/);
});

test('public pages do not expose QR menus or obsolete homepage links', () => {
  for (const page of ['index.html', 'en/index.html', 'sala-eventi/index.html',
    'en/private-events/index.html', 'privacy/index.html', 'en/privacy/index.html']) {
    const html = read(page);
    assert.doesNotMatch(html, /(?:href|content)="(?:https:\/\/thourazpub\.it)?\/(?:menu|listini|home)(?:\/|\.html|")/, page);
    for (const id of menuIds) assert.ok(!html.includes(id), page);
    assert.doesNotMatch(html, /"hasMenu"\s*:/, page);
  }
  const sitemap = read('sitemap.xml');
  assert.doesNotMatch(sitemap, /\/(?:home|menu|listini)\//);
});

test('QR visitors and legacy explanation links retain working navigation', () => {
  for (const page of ['listini/index.html', 'menu/index.html']) {
    assert.match(read(page), /class="site-link" href="\/"/);
  }
  const explanation = read('come-funziona.html');
  assert.match(explanation, /href="\/listini\/"/);
  assert.match(explanation, /name="robots" content="noindex/);
});

test('site pages expose a crawlable square brand icon and browser fallback', () => {
  for (const page of ['index.html', 'en/index.html', 'sala-eventi/index.html', 'en/private-events/index.html', 'listini/index.html']) {
    const html = read(page);
    const icon = html.match(/<link\b[^>]*rel="icon"[^>]*type="image\/png"[^>]*>/)?.[0];
    assert.ok(icon, `Missing PNG favicon on ${page}`);
    const href = icon.match(/href="([^"]+)"/)[1];
    const png = readFileSync(resolve(dist, `.${href}`));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20));
    assert.ok(png.readUInt32BE(16) >= 96);
    assert.ok(html.includes('href="/favicon.ico"'));
    assert.ok(html.includes('rel="apple-touch-icon"'));
  }
  const ico = readFileSync(resolve(dist, 'favicon.ico'));
  assert.equal(ico.readUInt16LE(2), 1);
  assert.ok(ico.readUInt16LE(4) >= 1);
  assert.ok(existsSync(resolve(dist, 'apple-touch-icon.png')));
});

test('both homepage languages identify the same named website to search engines', () => {
  for (const page of ['index.html', 'en/index.html']) {
    const html = read(page);
    const entities = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(match => JSON.parse(match[1]));
    const websites = entities.filter(entity => entity['@type'] === 'WebSite');
    assert.equal(websites.length, 1, `Missing or duplicate website identity on ${page}`);
    const website = websites[0];
    assert.equal(website.name, 'Thouraz Pub');
    assert.equal(website.url, 'https://thourazpub.it/');
    assert.equal(website['@id'], 'https://thourazpub.it/#website');
    assert.equal(website.publisher['@id'], entities.find(entity => entity['@type'] === 'BarOrPub')['@id']);
    assert.ok(html.includes('property="og:site_name" content="Thouraz Pub"'));
  }
});
