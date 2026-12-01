// テスト用: API v2 の events[] の要素と同じ形のオブジェクトを作る。
export function makeEvent(id, overrides = {}) {
  return {
    id,
    title: `イベント ${id}`,
    catch: `キャッチ ${id}`,
    description: `<p>説明 ${id}</p>`,
    url: `https://example.connpass.com/event/${id}/`,
    image_url: null,
    hash_tag: '',
    started_at: '2026-12-15T19:00:00+09:00',
    ended_at: '2026-12-15T21:00:00+09:00',
    limit: 30,
    event_type: 'participation',
    open_status: 'preopen',
    group: { id: 1, subdomain: 'example', title: 'Example Group', url: 'https://example.connpass.com/' },
    address: '',
    place: '',
    lat: null,
    lon: null,
    owner_id: 1,
    owner_nickname: 'owner',
    owner_display_name: 'Owner',
    accepted: 3,
    waiting: 0,
    published_at: '2026-12-01T12:00:00+09:00',
    updated_at: '2026-12-01T12:00:00+09:00',
    ...overrides,
  };
}

/** API v2 のレスポンスと同じ形 */
export function makePage(events, { available = events.length, start = 1 } = {}) {
  return { results_returned: events.length, results_available: available, results_start: start, events };
}
