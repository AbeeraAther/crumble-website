/* Crumble API client: orders live in the server's SQLite database (see server.py) */
(function () {
  async function call(method, url, body) {
    let res;
    try {
      res = await fetch(url, {
        method, credentials: 'same-origin',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) { const e = new Error('No connection to Crumble'); e.noServer = true; throw e; }
    const isJson = (res.headers.get('Content-Type') || '').includes('application/json');
    const data = isJson ? await res.json().catch(() => ({})) : {};
    if (!res.ok) {
      const e = new Error(data.error || 'Something went wrong'); e.status = res.status;
      if (!isJson) e.noServer = true; // a static host (GitHub Pages) answered, not server.py
      throw e;
    }
    return data;
  }

  /* demo mode: keep the order in this browser when no order server is reachable */
  const DEMO_KEY = 'crumble-demo-orders';
  function demoOrder(o) {
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(DEMO_KEY)) || []; } catch (e) {}
    const order = { ...o, code: 'CR-' + (1486 + saved.length), status: 'new', created: Date.now(), demo: true };
    try { localStorage.setItem(DEMO_KEY, JSON.stringify([...saved, order])); } catch (e) {}
    return order;
  }

  window.CrumbleAPI = {
    // customer
    placeOrder: payload => call('POST', '/api/orders', payload),
    demoOrder,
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
