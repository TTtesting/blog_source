const state = {
  token: localStorage.getItem('token') || '',
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  catalog: null,
  photos: [],
  styleId: 'classical',
  generationId: '',
  previewUrl: '',
  remaining: 3,
  sizeId: '30x40',
  frameId: 'black',
  address: JSON.parse(localStorage.getItem('address') || 'null'),
  remark: '',
  orderId: '',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const STATUS = {
  pending_pay: '待支付',
  making: '制作中',
  shipped: '已发货',
  completed: '已完成',
  cancelled: '已取消',
};

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || '请求失败');
  return data;
}

async function ensureLogin() {
  if (state.token) return;
  const data = await api('/api/auth/session', { method: 'POST', body: { nickname: '油画藏家' } });
  state.token = data.token;
  state.user = data.user;
  localStorage.setItem('token', data.token);
  localStorage.setItem('user', JSON.stringify(data.user));
}

function priceYuan() {
  const size = state.catalog?.sizes.find((item) => item.id === state.sizeId);
  if (!size) return '0.00';
  return state.frameId === 'none' ? size.canvasPriceYuan : size.framedPriceYuan;
}

function $(html) {
  document.getElementById('app').innerHTML = html;
}

function setTab(route) {
  document.querySelectorAll('#tabbar button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === route);
  });
  document.getElementById('tabbar').classList.toggle('hidden', !['#/', '#/mine'].includes(route));
}

function go(route) {
  location.hash = route;
}

async function renderHome() {
  $(''
    + '<div class="banner"><div class="banner-track" id="track">'
    + '<img src="/assets/corgi-after.jpg" alt="柯基油画" />'
    + '<img src="/assets/british-after.jpg" alt="英短油画" />'
    + '<img src="/assets/golden-after.jpg" alt="金毛油画" />'
    + '</div><div class="caption">古典肖像案例</div></div>'
    + '<div class="card"><h1>把毛孩子画进古典肖像</h1><div class="muted">上传照片，生成油画，装框寄到家</div>'
    + '<button class="primary" id="start">开始制作我的宠物油画</button></div>'
    + '<h2>成品案例</h2>'
    + ['corgi:柯基', 'british:英短', 'golden:金毛', 'ragdoll:布偶'].map((row) => {
      const [id, name] = row.split(':');
      return `<div class="card"><div class="pair"><img src="/assets/${id}-before.jpg" alt="${name}原照" /><img src="/assets/${id}-after.jpg" alt="${name}油画" /></div><div style="display:flex;justify-content:space-between;margin-top:8px"><span>${name}</span><span class="muted">原照 / 油画</span></div></div>`;
    }).join(''));
  document.getElementById('start').onclick = () => go('#/create');
  let i = 0;
  const track = document.getElementById('track');
  setInterval(() => {
    i = (i + 1) % 3;
    track.style.transform = `translateX(-${i * 100}%)`;
  }, 3500);
}

async function renderCreate() {
  await ensureLogin();
  state.catalog = state.catalog || await api('/api/catalog');
  const me = await api('/api/me');
  state.remaining = me.remainingGenerations;
  const photoHtml = state.photos.map((file, index) => `<img src="${URL.createObjectURL(file)}" data-remove="${index}" alt="已选照片" />`).join('');
  $(''
    + '<div class="topbar"><button id="back">返回</button><strong>上传与生成</strong></div>'
    + '<div class="card"><h2 style="margin-top:0">上传宠物照片</h2><div class="muted">建议 1-3 张正脸清晰照片，仅用于本次生成。</div>'
    + `<div class="photos">${photoHtml}${state.photos.length < 3 ? '<label class="slot">+<input id="picker" type="file" accept="image/*" multiple hidden /></label>' : ''}</div></div>`
    + '<h2>选择风格</h2>'
    + state.catalog.styles.map((item) => `<div class="card style ${state.styleId === item.id ? 'active' : ''}" data-style="${item.id}"><div>${item.name}</div><div class="muted">${item.subtitle}</div></div>`).join('')
    + `<div class="muted" style="margin-top:12px">今日剩余免费生成 ${state.remaining} 次</div>`
    + (state.catalog.aiMode === 'local-oil-paint' ? '<div class="muted">当前为本地油画滤镜演示。配置通义万相密钥后将调用真实 AI 生成。</div>' : '')
    + '<button class="primary" id="generate">生成油画</button>');
  document.getElementById('back').onclick = () => go('#/');
  document.querySelectorAll('[data-style]').forEach((el) => {
    el.onclick = () => { state.styleId = el.dataset.style; renderCreate(); };
  });
  document.querySelectorAll('[data-remove]').forEach((el) => {
    el.onclick = () => { state.photos.splice(Number(el.dataset.remove), 1); renderCreate(); };
  });
  const picker = document.getElementById('picker');
  if (picker) {
    picker.onchange = () => {
      state.photos = state.photos.concat([...picker.files]).slice(0, 3);
      renderCreate();
    };
  }
  document.getElementById('generate').onclick = async () => {
    if (!state.photos.length) return alert('请先上传照片');
    try {
      const form = new FormData();
      form.append('photos', state.photos[0], state.photos[0].name || 'pet.jpg');
      const uploaded = await api('/api/upload', { method: 'POST', body: form });
      const generation = await api('/api/generations', {
        method: 'POST',
        body: { uploadId: uploaded.uploads[0].id, styleId: state.styleId },
      });
      state.generationId = generation.id;
      go(`#/generating?eta=${generation.estimatedSeconds}`);
    } catch (error) {
      alert(error.message);
    }
  };
}

async function renderGenerating() {
  const eta = new URLSearchParams(location.hash.split('?')[1] || '').get('eta') || '8';
  $(`<div class="center"><div class="spin"></div><h1>画师正在落笔</h1><div class="muted">预计等待 ${eta} 秒，请稍候</div><div class="muted" id="status">准备画布</div></div>`);
  const poll = async () => {
    try {
      const data = await api(`/api/generations/${state.generationId}`);
      const map = { pending: '已进入画室队列', running: '正在渲染油画质感', succeeded: '绘制完成', failed: '生成失败' };
      const statusEl = document.getElementById('status');
      if (statusEl) statusEl.textContent = map[data.status] || data.status;
      if (data.status === 'succeeded') {
        state.previewUrl = data.resultUrl;
        state.remaining = data.remainingGenerations;
        go('#/preview');
        return;
      }
      if (data.status === 'failed') {
        alert(data.error || '生成失败');
        go('#/create');
        return;
      }
      setTimeout(poll, 1000);
    } catch (error) {
      setTimeout(poll, 1600);
    }
  };
  poll();
}

function renderPreview() {
  $(''
    + '<div class="topbar"><button id="back">返回</button><strong>预览确认</strong></div>'
    + `<img class="preview" src="${state.previewUrl}" alt="油画预览" />`
    + '<div class="muted" style="margin-top:10px">最终以印刷装框实物为准</div>'
    + `<div class="muted">今日剩余免费生成 ${state.remaining} 次</div>`
    + '<button class="ghost" id="again">重新生成</button>'
    + '<button class="ghost" id="save">保存到相册</button>'
    + '<button class="primary" id="order">满意，去下单</button>');
  document.getElementById('back').onclick = () => go('#/create');
  document.getElementById('again').onclick = () => go('#/create');
  document.getElementById('save').onclick = () => {
    const a = document.createElement('a');
    a.href = state.previewUrl;
    a.download = 'pet-oil-painting.jpg';
    a.click();
  };
  document.getElementById('order').onclick = () => go('#/checkout');
}

async function renderCheckout() {
  state.catalog = state.catalog || await api('/api/catalog');
  const addr = state.address || { name: '', phone: '', region: '', detail: '' };
  $(''
    + '<div class="topbar"><button id="back">返回</button><strong>确认订单</strong></div>'
    + `<img class="preview" style="height:180px;object-fit:cover" src="${state.previewUrl}" alt="下单预览" />`
    + '<h2>选择尺寸</h2><div class="chips">'
    + state.catalog.sizes.map((item) => `<div class="chip ${state.sizeId === item.id ? 'active' : ''}" data-size="${item.id}">${item.name}</div>`).join('')
    + '</div><h2>装框选项</h2><div class="chips">'
    + state.catalog.frames.map((item) => `<div class="chip ${state.frameId === item.id ? 'active' : ''}" data-frame="${item.id}">${item.name}</div>`).join('')
    + `</div><div class="card">应付 <span class="gold">¥${priceYuan()}</span></div>`
    + '<h2>收货地址</h2>'
    + `<input id="name" placeholder="收件人" value="${escapeHtml(addr.name || '')}" />`
    + `<input id="phone" placeholder="手机号" value="${escapeHtml(addr.phone || '')}" />`
    + `<input id="region" placeholder="省市区" value="${escapeHtml(addr.region || '')}" />`
    + `<input id="detail" placeholder="详细地址" value="${escapeHtml(addr.detail || '')}" />`
    + `<h2>备注</h2><input id="remark" placeholder="可选，如宠物名字" value="${escapeHtml(state.remark || '')}" />`
    + '<button class="primary" id="pay">立即支付</button>');
  document.getElementById('back').onclick = () => go('#/preview');
  document.querySelectorAll('[data-size]').forEach((el) => {
    el.onclick = () => { state.sizeId = el.dataset.size; renderCheckout(); };
  });
  document.querySelectorAll('[data-frame]').forEach((el) => {
    el.onclick = () => { state.frameId = el.dataset.frame; renderCheckout(); };
  });
  document.getElementById('pay').onclick = async () => {
    const address = {
      name: document.getElementById('name').value.trim(),
      phone: document.getElementById('phone').value.trim(),
      region: document.getElementById('region').value.trim(),
      detail: document.getElementById('detail').value.trim(),
    };
    state.remark = document.getElementById('remark').value.trim();
    state.address = address;
    localStorage.setItem('address', JSON.stringify(address));
    try {
      const created = await api('/api/orders', {
        method: 'POST',
        body: {
          generationId: state.generationId,
          sizeId: state.sizeId,
          frameId: state.frameId,
          remark: state.remark,
          address,
        },
      });
      const pay = await api(`/api/orders/${created.order.id}/pay`, { method: 'POST' });
      if (pay.pay.mock) {
        if (!confirm(pay.pay.message)) {
          state.orderId = created.order.id;
          go(`#/order?id=${created.order.id}`);
          return;
        }
        await api(`/api/orders/${created.order.id}/mock-pay`, { method: 'POST' });
      }
      state.orderId = created.order.id;
      go(`#/order?id=${created.order.id}`);
    } catch (error) {
      alert(error.message);
    }
  };
}

async function renderOrders() {
  const data = await api('/api/orders');
  $(''
    + '<div class="topbar"><button id="back">返回</button><strong>我的订单</strong></div>'
    + (data.orders.map((order) => `<div class="card order" data-id="${order.id}"><img src="${order.previewUrl}" alt="" /><div><div>${order.sizeName} · ${order.frameName}</div><div class="gold">¥${order.priceYuan}</div><div class="muted">${STATUS[order.status]}</div></div></div>`).join('')
      || '<div class="muted" style="margin-top:40px;text-align:center">暂无订单</div>'));
  document.getElementById('back').onclick = () => go('#/mine');
  document.querySelectorAll('[data-id]').forEach((el) => {
    el.onclick = () => go(`#/order?id=${el.dataset.id}`);
  });
}

async function renderOrder() {
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id') || state.orderId;
  const { order } = await api(`/api/orders/${id}`);
  $(''
    + '<div class="topbar"><button id="back">返回</button><strong>订单详情</strong></div>'
    + `<img class="preview" src="${order.previewUrl}" alt="订单油画" />`
    + `<div class="card"><div>状态：${STATUS[order.status]}</div><div>${order.sizeName} · ${order.frameName}</div><div class="gold">¥${order.priceYuan}</div><div class="muted">${order.remark || ''}</div></div>`
    + `<div class="card"><div>${order.address.name} ${order.address.phone}</div><div class="muted">${order.address.region} ${order.address.detail}</div>${order.trackingNo ? `<div>物流单号：${order.trackingNo}</div>` : ''}</div>`
    + (order.status === 'pending_pay' ? '<button class="primary" id="repay">重新支付</button><button class="ghost" id="cancel">取消订单</button>' : ''));
  document.getElementById('back').onclick = () => go('#/orders');
  const repay = document.getElementById('repay');
  const cancel = document.getElementById('cancel');
  if (repay) {
    repay.onclick = async () => {
      await api(`/api/orders/${id}/mock-pay`, { method: 'POST' });
      renderOrder();
    };
  }
  if (cancel) {
    cancel.onclick = async () => {
      await api(`/api/orders/${id}/cancel`, { method: 'POST' });
      renderOrder();
    };
  }
}

function renderMine() {
  $(''
    + `<div class="card" style="display:flex;gap:12px;align-items:center"><img src="/assets/corgi-after.jpg" style="width:56px;height:56px;border-radius:50%;object-fit:cover" alt="" /><div><div>${state.user?.nickname || '油画藏家'}</div><div class="muted">演示环境使用本地会话</div></div></div>`
    + '<div class="card" id="orders">我的订单</div>'
    + '<div class="card" id="address">我的地址</div>'
    + '<div class="card" id="cs">客服微信：pet-oil-care</div>'
    + '<div class="card" id="agree">用户协议</div>'
    + '<div class="card" id="privacy">隐私政策</div>'
    + '<div class="card"><a href="/admin/" style="color:var(--gold)">管理后台</a></div>');
  document.getElementById('orders').onclick = () => go('#/orders');
  document.getElementById('address').onclick = () => go('#/address');
  document.getElementById('cs').onclick = async () => {
    await navigator.clipboard.writeText('pet-oil-care');
    alert('已复制客服微信');
  };
  document.getElementById('agree').onclick = () => go('#/agreement');
  document.getElementById('privacy').onclick = () => go('#/privacy');
}

function renderAddress() {
  const addr = state.address || { name: '', phone: '', region: '', detail: '' };
  $(''
    + '<div class="topbar"><button id="back">返回</button><strong>我的地址</strong></div>'
    + `<input id="name" placeholder="收件人" value="${escapeHtml(addr.name || '')}" />`
    + `<input id="phone" placeholder="手机号" value="${escapeHtml(addr.phone || '')}" />`
    + `<input id="region" placeholder="省市区" value="${escapeHtml(addr.region || '')}" />`
    + `<input id="detail" placeholder="详细地址" value="${escapeHtml(addr.detail || '')}" />`
    + '<button class="primary" id="save">保存地址</button>');
  document.getElementById('back').onclick = () => go('#/mine');
  document.getElementById('save').onclick = () => {
    state.address = {
      name: document.getElementById('name').value.trim(),
      phone: document.getElementById('phone').value.trim(),
      region: document.getElementById('region').value.trim(),
      detail: document.getElementById('detail').value.trim(),
    };
    localStorage.setItem('address', JSON.stringify(state.address));
    go('#/mine');
  };
}

function renderDoc(title, body) {
  $(`<div class="topbar"><button id="back">返回</button><strong>${title}</strong></div><div class="card">${body}</div>`);
  document.getElementById('back').onclick = () => go('#/mine');
}

async function route() {
  const hash = location.hash || '#/';
  const path = hash.split('?')[0];
  setTab(path === '#/mine' ? '#/mine' : path === '#/' ? '#/' : '');
  try {
    if (path === '#/') await renderHome();
    else if (path === '#/create') await renderCreate();
    else if (path === '#/generating') await renderGenerating();
    else if (path === '#/preview') renderPreview();
    else if (path === '#/checkout') await renderCheckout();
    else if (path === '#/orders') await renderOrders();
    else if (path === '#/order') await renderOrder();
    else if (path === '#/mine') renderMine();
    else if (path === '#/address') renderAddress();
    else if (path === '#/agreement') renderDoc('用户协议', '<p>预览图仅供确认构图与风格，最终以印刷装框实物为准。未支付订单可自行取消。</p>');
    else if (path === '#/privacy') renderDoc('隐私政策', '<p>宠物照片仅用于本次油画生成与订单制作。您可以联系客服删除服务器上的原图。</p>');
    else await renderHome();
  } catch (error) {
    $(`<div class="card">${error.message}</div>`);
  }
}

document.getElementById('tabbar').onclick = (event) => {
  const routeName = event.target.dataset.route;
  if (routeName) go(routeName);
};

window.addEventListener('hashchange', route);
ensureLogin().finally(route);
