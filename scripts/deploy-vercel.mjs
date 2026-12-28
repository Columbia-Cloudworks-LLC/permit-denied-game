import { createHash } from 'node:crypto';
import { readdir, readFile, appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { githubVanityRedirectRoute } from './github-redirect.mjs';
import { vercelApi } from './vercel-api.mjs';

// Upload only compiled files in Build Output API format. Let Vercel process
// that output normally so project integrations, including analytics, get routes.
export async function staticDeploymentFiles(directory) {
  const files = [{ file: '.vercel/output/config.json', data: Buffer.from(JSON.stringify({
    version: 3,
    routes: [
      githubVanityRedirectRoute(),
      { src: '/(.*)', headers: { 'referrer-policy': 'no-referrer' }, continue: true },
      { src: '/privacy/?', dest: '/privacy/index.html', headers: { 'cache-control': 'no-cache' } },
      { src: '/terms/?', dest: '/terms/index.html', headers: { 'cache-control': 'no-cache' } },
      { src: '/assets/(.*)', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
      { src: '/designer', status: 308, headers: { Location: '/designer/' } },
      { src: '/designer/', dest: '/designer/index.html', headers: { 'cache-control': 'no-cache' } },
      { src: '/(index\\.html)?', headers: { 'cache-control': 'no-cache' }, continue: true },
      { src: '/build.json', headers: { 'cache-control': 'no-store' }, continue: true },
      { src: '/sw.js', headers: { 'cache-control': 'no-cache', 'content-type': 'application/javascript; charset=utf-8' }, continue: true },
      { src: '/workbox-(.*)\\.js', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
      { src: '/manifest.webmanifest', headers: { 'cache-control': 'no-cache', 'content-type': 'application/manifest+json' }, continue: true },
      { handle: 'filesystem' },
      { src: '/designer/(.*)', status: 404 },
      // The postcard cache must never store the HTML shell as a successful image.
      { src: '/atlas/(.*)', status: 404 },
      { src: '/(.*)', dest: '/index.html' },
    ],
  })).toString('base64'), encoding: 'base64' }];
  async function visit(relative) {
    for (const entry of await readdir(path.join(directory, relative), { withFileTypes: true })) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) throw new Error('Deployment output must not contain symlinks');
      if (entry.isDirectory()) await visit(name);
      else if (entry.isFile()) files.push({ file: `.vercel/output/static/${name}`, data: (await readFile(path.join(directory, name))).toString('base64'), encoding: 'base64' });
    }
  }
  await visit('');
  if (!files.some(file => file.file === '.vercel/output/static/index.html')) throw new Error('Missing built index.html');
  return files;
}

// The deployment JSON has a 10 MB limit. For large builds submit a digest
// manifest, then send just the compiled files Vercel does not already have.
export async function createDeployment(api, payload, upload) {
  const create = files => api('/v13/deployments', { ...payload, files });
  if (Buffer.byteLength(JSON.stringify(payload)) < 8_000_000) return create(payload.files);
  const content = new Map();
  const manifest = payload.files.map(({ file, data }) => {
    const bytes = Buffer.from(data, 'base64');
    const sha = createHash('sha1').update(bytes).digest('hex');
    content.set(sha, bytes);
    return { file, sha, size: bytes.length };
  });
  // A server may request missing hashes in batches. Never retry creation on
  // an ambiguous network failure or upload paths supplied by a remote response.
  for (;;) {
    try {
      return await create(manifest);
    } catch (error) {
      if (!(error instanceof Error) || !('missingFiles' in error)) throw error;
      if (!Array.isArray(error.missingFiles) || !error.missingFiles.length) throw error;
      const missing = [...new Set(error.missingFiles)];
      if (!missing.every(sha => content.has(sha))) throw error;
      console.log('Uploading %d missing build files', missing.length);
      async function worker() {
        while (missing.length) {
          const sha = missing.pop();
          await upload(sha, content.get(sha));
          content.delete(sha);
        }
      }
      await Promise.all(Array.from({ length: Math.min(8, missing.length) }, worker));
    }
  }
}

export async function uploadFile({ token, teamId }, sha, bytes, request = fetch) {
  const url = new URL('https://api.vercel.com/v2/files');
  url.searchParams.set('teamId', teamId);
  for (let attempt = 0; ; attempt++) {
    // File uploads are content-addressed. Retrying the same digest is safe,
    // unlike retrying an ambiguous deployment creation.
    let response;
    try {
      response = await request(url, {
        method: 'POST', body: bytes, signal: AbortSignal.timeout(60000),
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream',
          'Content-Length': String(bytes.length), 'x-vercel-digest': sha },
      });
      await response.arrayBuffer();
    } catch (error) {
      if (attempt >= 4 || !(error instanceof TypeError ||
          (error instanceof Error && error.name === 'TimeoutError'))) throw error;
      await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** attempt));
      continue;
    }
    if (response.ok) return;
    if (attempt >= 4 || (response.status !== 429 && response.status < 500)) {
      throw new Error(`File upload failed for ${sha} (HTTP ${response.status})`);
    }
    const seconds = Number(response.headers.get('retry-after')) || 2 ** attempt;
    await new Promise(resolve => setTimeout(resolve, Math.min(60, seconds) * 1000));
  }
}

export async function deploy() {
  const { token, teamId, projectId, target } = deploymentConfig(process.env);
  const vercel = vercelApi({ token, teamId });
  const api = async (endpoint, body) => (await vercel(endpoint, { method: body ? 'POST' : 'GET', body })).data;
  const project = await api(`/v9/projects/${projectId}`);
  const files = await staticDeploymentFiles('dist');
  const deployment = await createDeployment(api, {
    version: 2, name: project.name, project: projectId, files,
    ...(target === 'production' ? { target: 'production' } : {}),
    meta: { githubCommitSha: process.env.DEPLOY_SHA || '', githubCommitRef: process.env.DEPLOY_BRANCH || '' },
  }, (sha, bytes) => uploadFile({ token, teamId }, sha, bytes));
  console.log(`Vercel deployment created: ${deployment.id}`);
  for (let attempt = 0; attempt < 120; attempt++) {
    const result = await api(`/v13/deployments/${deployment.id}`);
    if (result.readyState === 'READY') return announceDeployment(result, target);
    if (['ERROR', 'CANCELED'].includes(result.readyState)) throw new Error(`Vercel deployment ${result.readyState}: ${result.errorMessage || result.errorCode || deployment.id}`);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw new Error(`Timed out waiting for Vercel deployment ${deployment.id}`);
}

/** Token, team, project and a production or preview target, all required. */
function deploymentConfig(env) {
  const { VERCEL_TOKEN: token, VERCEL_ORG_ID: teamId, VERCEL_PROJECT_ID: projectId, DEPLOY_TARGET: target } = env;
  if (![token, teamId, projectId].every(Boolean) || !['production', 'preview'].includes(target)) throw new Error('Missing or invalid deployment configuration');
  return { token, teamId, projectId, target };
}

/** Report a ready deployment's URL to the console and, in Actions, to the step output and summary. */
async function announceDeployment(result, target) {
  if (result.aliasError) throw new Error(`Vercel alias failed: ${result.aliasError.message}`);
  const url = `https://${result.url}`;
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `url=${url}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### ${target} deployment\n${url}\n`);
  console.log(`Deployment ready: ${url}`);
  return url;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await deploy();
