import {get, set, tr} from '../store';

export const REPORTS = '/api/v1/tally-reports';
export const SHEETS = '/api/v1/sheets';

export class ApiError extends Error {
    constructor(message: string, readonly offline = false, readonly fields: Record<string, string> = {}) { super(message); }
}
export const messageOf = (e: unknown) => e instanceof Error ? e.message : String(e);

const csrf = () => decodeURIComponent(document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='))?.split('=')[1] ?? '');

export async function request(url: string, options: {method?: string; json?: unknown; body?: BodyInit} = {}): Promise<Response> {
    const method = options.method ?? 'GET';
    const headers: Record<string, string> = {'Accept-Language': get().lang};
    if (options.json !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET') headers['X-XSRF-TOKEN'] = csrf();
    let res: Response;
    try {
        res = await fetch(url, {method, headers, credentials: 'same-origin', body: options.json !== undefined ? JSON.stringify(options.json) : options.body});
    } catch {
        throw new ApiError(tr(method === 'GET' ? 'offline' : 'offlineSave'), true);      // no network, not a server error
    }
    if (res.ok) return res;
    if (res.status === 401 && !url.startsWith('/api/auth/')) set({me: null, dialog: null, viewing: null});   // session expired
    const problem = await res.json().catch(() => null) as {detail?: string; errors?: Record<string, string>} | null;
    throw new ApiError(problem?.detail || `HTTP ${res.status}`, false, problem?.errors ?? {});
}

/** JSON in, JSON out; null for an empty answer (202 of an e-mail, 204). */
export async function api<T>(url: string, method = 'GET', json?: unknown): Promise<T> {
    const res = await request(url, {method, json});
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T;
}

export async function upload<T>(url: string, fields: [string, string | Blob, string?][]): Promise<T> {
    const body = new FormData();
    fields.forEach(([name, value, file]) => value instanceof Blob ? body.append(name, value, file ?? 'file') : body.append(name, value));
    return (await request(url, {method: 'POST', body})).json() as Promise<T>;
}
