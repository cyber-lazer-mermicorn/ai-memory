import { createServer } from 'http';
import { parse } from 'url';
import { GET } from '../app/api/health/route';

describe('HTTP health route', () => {
  it('returns ok status', async () => {
    const res = await GET();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.status).toBe('ok');
    expect(body.service).toBe('ai-memory');
  });
});
