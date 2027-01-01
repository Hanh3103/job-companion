import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { aiRequestTimeoutMilliseconds, type AiConfiguration } from '../../../shared/contracts/aiSettings';
import { AiSettingsError } from './aiSettingsError';
import { assertRequestUrl } from './aiEndpointPolicy';

const maximumRequestBytes = 1_048_576;
const maximumResponseBytes = 131_072;

async function localAddress(): Promise<{ address: string; family: 4 | 6 }> {
  const addresses = await lookup('localhost', { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some(item => !(
    (isIP(item.address) === 4 && /^127\./.test(item.address)) || item.address === '::1'
  ))) throw new AiSettingsError('DENIED', 'Localhost did not resolve exclusively to loopback addresses.');
  const selected = addresses.find(item => item.family === 4) ?? addresses[0];
  return { address: selected.address, family: selected.family === 4 ? 4 : 6 };
}

/** Uses Node transports directly: no environment proxies, redirects, or renderer session. */
export function protectedProviderFetch(configuration: AiConfiguration): typeof fetch {
  return async (input, init): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const url = assertRequestUrl(configuration, rawUrl, method);
    const body = init?.body;
    if (body != null && (typeof body !== 'string' || Buffer.byteLength(body) > maximumRequestBytes)) {
      throw new AiSettingsError('VALIDATION', 'The provider request exceeded its allowed size.');
    }
    const headers = new Headers(init?.headers);
    const requestHeaders: Record<string, string> = {};
    headers.forEach((value, key) => { requestHeaders[key] = value; });
    if (headers.has('cookie') || headers.has('proxy-authorization') || headers.has('host')) {
      throw new AiSettingsError('DENIED', 'The request headers are not allowed.');
    }
    const resolved = configuration.kind === 'local' ? await localAddress() : null;
    const transport = url.protocol === 'https:' ? https : http;
    return await new Promise<Response>((resolve, reject) => {
      if (init?.signal?.aborted) {
        reject(new AiSettingsError('CANCELED', 'The request was canceled.'));
        return;
      }
      const request = transport.request(url, {
        method,
        headers: requestHeaders,
        agent: false,
        signal: init?.signal ?? undefined,
        maxHeaderSize: 16384,
        // Keep the hostname for TLS certificate checks, but pin local connections.
        ...(resolved ? { hostname: resolved.address, servername: 'localhost' } : {}),
      }, response => {
        const status = response.statusCode ?? 502;
        if (status >= 300 && status < 400) {
          response.destroy();
          reject(new AiSettingsError('DENIED', 'Provider redirects are not allowed.'));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maximumResponseBytes) {
            response.destroy();
            reject(new AiSettingsError('RESPONSE', 'The provider response exceeded the allowed size.'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('error', () => reject(new AiSettingsError('UNAVAILABLE', 'The provider response could not be read.')));
        response.on('end', () => {
          const responseHeaders = new Headers();
          responseHeaders.set('content-type', String(response.headers['content-type'] ?? 'application/json'));
          try {
            resolve(new Response(status === 204 || status === 205 ? null : Buffer.concat(chunks), { status, headers: responseHeaders }));
          } catch {
            reject(new AiSettingsError('RESPONSE', 'The provider returned an invalid HTTP response.'));
          }
        });
      });
      request.setTimeout(aiRequestTimeoutMilliseconds, () => request.destroy(new Error('Request timeout')));
      request.on('error', () => reject(new AiSettingsError(
        init?.signal?.aborted ? 'CANCELED' : 'UNAVAILABLE',
        init?.signal?.aborted ? 'The request was canceled.' : 'The endpoint is unavailable. Check the runtime, network, and model access.',
      )));
      if (typeof body === 'string') request.write(body);
      request.end();
    });
  };
}
