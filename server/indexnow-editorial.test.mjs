// @vitest-environment node

import { expect, test } from 'vitest';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { buildSitemapEntries, renderSitemapXml } from './seo-assets.mjs';

const execFileAsync = promisify(execFile);
const scriptPath = fileURLToPath(new URL('../scripts/submit-indexnow.mjs', import.meta.url));
const editorialUrl = '/Info/%D0%9B%D1%91%D0%BD/';

test('submits editorial unicode URL from sitemap without reserved paths', async () => {
  const submissions = [];
  let origin = '';
  const server = createServer((req, res) => {
    if (req.url === '/sitemap.xml') {
      const xml = renderSitemapXml(
        buildSitemapEntries({
          origin,
          editorialPaths: ['/Info/Лён/', '/manager/private'],
        }),
      );
      res.writeHead(200, { 'Content-Type': 'application/xml' });
      res.end(xml);
      return;
    }
    if (req.url === '/indexnow' && req.method === 'POST') {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        submissions.push(JSON.parse(body));
        res.writeHead(202);
        res.end();
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  try {
    await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
    const { port } = server.address();
    origin = `http://127.0.0.1:${port}`;

    await execFileAsync(process.execPath, [scriptPath], {
      timeout: 4_000,
      env: {
        REACT_APP_SITE_URL: origin,
        INDEXNOW_SITEMAP_URL: `${origin}/sitemap.xml`,
        INDEXNOW_ENDPOINT: `${origin}/indexnow`,
        INDEXNOW_KEY: 'synthetic-indexnow-test',
      },
    });

    const urls = submissions.flatMap((entry) => entry.urlList ?? []);
    expect(submissions).toHaveLength(1);
    expect(urls).toContain(`${origin}${editorialUrl}`);
    expect(urls).toContain(`${origin}/catalog`);
    expect(urls.some((url) => /\/manager\/private\/?($|\?)/.test(url))).toBe(false);
  } finally {
    await new Promise((resolve) => {
      if (server.listening) server.close(resolve);
      else resolve();
    });
  }
});
