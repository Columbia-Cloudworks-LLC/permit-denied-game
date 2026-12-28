import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { staticDeploymentFiles, deploy, createDeployment, uploadFile } from './deploy-vercel.mjs';
import { githubVanityRedirectRoute } from './github-redirect.mjs';

test('packages static output byte-for-byte in Build Output API format', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'permit-deployment-'));
  try {
    await mkdir(path.join(root, 'assets'));
    await writeFile(path.join(root, 'index.html'), '<html>game</html>');
    await writeFile(path.join(root, 'assets', 'image.bin'), Buffer.from([0, 255, 17]));
    const files = await staticDeploymentFiles(root);
    assert.equal(files.length, 3);
    const binary = files.find(f => f.file.endsWith('/assets/image.bin'));
    assert.deepEqual(Buffer.from(binary.data, 'base64'), Buffer.from([0, 255, 17]));
    const config = JSON.parse(Buffer.from(files[0].data, 'base64'));
    assert.equal(config.version, 3);
    assert.deepEqual(config.routes[0], githubVanityRedirectRoute());
    assert.equal(config.routes.find(r => r.src === '/privacy/?').dest, '/privacy/index.html');
    assert.equal(config.routes.find(r => r.src === '/terms/?').dest, '/terms/index.html');
    assert.equal(config.routes[1].headers['referrer-policy'], 'no-referrer');
    const atlas = config.routes.findIndex(route => route.src === '/atlas/(.*)');
    assert.ok(atlas > config.routes.findIndex(route => route.handle === 'filesystem'));
    assert.equal(config.routes[atlas].status, 404);
    assert.equal(config.routes.at(-1).dest, '/index.html');
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('refuses an incomplete build', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'permit-deployment-'));
  try { await assert.rejects(staticDeploymentFiles(root), /index.html/); }
  finally { await rm(root, { recursive: true, force: true }); }
});

test('designer routes stay isolated from the game fallback', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'permit-deployment-'));
  try {
    await writeFile(path.join(root, 'index.html'), '<html>game</html>');
    const files = await staticDeploymentFiles(root);
    const config = JSON.parse(Buffer.from(files[0].data, 'base64'));
    const missing = config.routes.findIndex(route => route.src === '/designer/(.*)');
    assert.equal(config.routes[missing].status, 404);
    assert.ok(missing < config.routes.length - 1);
    assert.ok(!config.routes.some(route => route.src?.startsWith('/catalog')));
    const shell = config.routes.find(route => route.src === '/(index\\.html)?');
    assert.equal(shell.headers['cache-control'], 'no-cache');
    assert.equal(config.routes.find(route => route.src === '/build.json').headers['cache-control'], 'no-store');
    assert.equal(config.routes.find(route => route.src === '/sw.js').headers['cache-control'], 'no-cache');
    assert.equal(config.routes.find(route => route.src === '/workbox-(.*)\\.js').headers['cache-control'], 'public, max-age=31536000, immutable');
    assert.equal(config.routes.find(route => route.src === '/manifest.webmanifest').headers['content-type'], 'application/manifest+json');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('processes prebuilt output through Vercel so project analytics routes are provisioned', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'permit-deployment-'));
  const cwd = process.cwd(), originalFetch = globalThis.fetch;
  const names = ['VERCEL_TOKEN', 'VERCEL_ORG_ID', 'VERCEL_PROJECT_ID', 'DEPLOY_TARGET', 'DEPLOY_SHA', 'DEPLOY_BRANCH', 'GITHUB_OUTPUT', 'GITHUB_STEP_SUMMARY'];
  const originalEnv = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const sha = 'a'.repeat(40);
  try {
    await mkdir(path.join(root, 'dist/catalog'), { recursive: true });
    await writeFile(path.join(root, 'dist/index.html'), '<html>verified CI output</html>');
    await writeFile(path.join(root, 'dist/catalog/release.json'), JSON.stringify({ url: `https://assets.permitdenied.app/releases/${'b'.repeat(64)}.json`, commit: sha }));
    process.chdir(root);
    Object.assign(process.env, { VERCEL_TOKEN: 'test', VERCEL_ORG_ID: 'team', VERCEL_PROJECT_ID: 'project', DEPLOY_TARGET: 'preview', DEPLOY_SHA: sha });
    delete process.env.GITHUB_OUTPUT;
    delete process.env.GITHUB_STEP_SUMMARY;
    let created = false;
    globalThis.fetch = async (url, options) => {
      assert.equal(url.searchParams.get('teamId'), 'team');
      if (options.method === 'POST') {
        assert.equal(url.pathname, '/v13/deployments');
        assert.equal(url.searchParams.has('prebuilt'), false, 'the shortcut bypasses project analytics route provisioning');
        const body = JSON.parse(options.body);
        assert.equal(body.version, 2);
        assert.equal(body.meta.githubCommitSha, sha);
        assert.ok(body.files.every(file => file.file.startsWith('.vercel/output/')));
        assert.equal(Buffer.from(body.files.find(file => file.file.endsWith('/static/index.html')).data, 'base64').toString(), '<html>verified CI output</html>');
        created = true;
        return Response.json({ id: 'deployment' });
      }
      return Response.json(url.pathname.startsWith('/v9/projects/') ? { name: 'permit-denied' } : { readyState: 'READY', url: 'preview.example.com' });
    };
    assert.equal(await deploy(), 'https://preview.example.com');
    assert.equal(created, true);
  } finally {
    process.chdir(cwd);
    globalThis.fetch = originalFetch;
    for (const name of names) {
      if (originalEnv[name] === undefined) delete process.env[name];
      else process.env[name] = originalEnv[name];
    }
    await rm(root, { recursive: true, force: true });
  }
});

test('large releases negotiate missing digests, deduplicate files and upload original binary bytes', async () => {
  const bytes = Buffer.alloc(3_100_000, 255);
  const files = ['first','second'].map(file => ({ file, data: bytes.toString('base64'), encoding: 'base64' }));
  let requests = 0, uploads = 0;
  const credentials = { token: 'test', teamId: 'team' };
  const { vercelApi } = await import('./vercel-api.mjs');
  const request = async (url, options) => {
    assert.equal(url.searchParams.get('teamId'), 'team');
    if (url.pathname === '/v2/files') {
      assert.deepEqual(options.body, bytes);
      assert.equal(options.headers['Content-Length'], String(bytes.length));
      assert.match(options.headers['x-vercel-digest'], /^[a-f0-9]{40}$/);
      uploads++;
      return new Response(null, { status: 200 });
    }
    assert.equal(url.pathname, '/v13/deployments');
    assert.ok(options.body.length < 1000);
    const { files, version } = JSON.parse(options.body);
    assert.equal(version, 2);
    assert.equal(files.length, 2);
    assert.equal(files[0].size, bytes.length);
    assert.equal(files[0].sha, files[1].sha);
    if (requests++) return Response.json({ id: 'ready' });
    return Response.json({ error: { code: 'missing_files', missing: files.map(f => f.sha) } }, { status: 400 });
  };
  const api = vercelApi({ ...credentials, request });
  const result = await createDeployment(async (endpoint, body) => (await api(endpoint, { method: 'POST', body })).data,
    { version: 2, files }, (sha, data) => uploadFile(credentials, sha, data, request));
  assert.equal(result.id, 'ready');
  assert.equal(uploads, 1);
  assert.equal(requests, 2);
});

test('retry only transient file failures and never replay an ambiguous deployment', async () => {
  const credentials = { token: 'test', teamId: 'team' };
  const data = Buffer.from([0, 255, 32]);
  let calls = 0;
  await uploadFile(credentials, 'digest', data, async (_url, options) => {
    assert.deepEqual(options.body, data);
    calls++;
    return new Response(null, { status: calls === 1 ? 429 : 200, headers: { 'retry-after': '0.01' } });
  });
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(uploadFile(credentials, 'digest', data, async () => {
    calls++;
    return new Response(null, { status: 403 });
  }), /HTTP 403/);
  assert.equal(calls, 1);
  calls = 0;
  const payload = { files: [{ file: 'atlas', data: Buffer.alloc(6_000_000).toString('base64') }] };
  const unexpected = () => assert.fail('Never upload an unrequested file');
  await assert.rejects(createDeployment(async () => {
    calls++;
    throw new TypeError('connection closed');
  }, payload, unexpected), /connection closed/);
  assert.equal(calls, 1);
  await assert.rejects(createDeployment(async () => {
    throw Object.assign(new Error('invalid list'), { missingFiles: ['not-in-the-build'] });
  }, payload, unexpected), /invalid list/);
});
