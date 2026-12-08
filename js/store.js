/* Crumble API client: orders live in the server's SQLite database (see server.py) */
(function () {
  async function call(method, url, body) {
    const res = await fetch(url, {
      method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || 'Something went wrong'); e.status = res.status; throw e; }
    return data;
  }

  window.CrumbleAPI = {
    // customer
    placeOrder: payload => call('POST', '/api/orders', payload),
    orderStatus: code => call('GET', '/api/orders/' + encodeURIComponent(code)),
    // staff
    me: () => call('GET', '/api/staff/me'),
    login: pin => call('POST', '/api/staff/login', { pin }),
    logout: () => call('POST', '/api/staff/logout'),
    orders: () => call('GET', '/api/staff/orders'),
    setStatus: (code, status) => call('PATCH', '/api/staff/orders/' + encodeURIComponent(code), { status }),
    resetDemo: () => call('POST', '/api/staff/reset-demo'),
    /* live updates; calls fn() whenever any order changes, onLost() if the session ends */
    live(fn, onLost) {
      const es = new EventSource('/api/staff/stream');
      es.addEventListener('update', fn);
      es.onerror = async () => {
        try { const { staff } = await call('GET', '/api/staff/me'); if (!staff) { es.close(); onLost && onLost(); } } catch (e) {}
      };
      return es;
    },
  };
})();
