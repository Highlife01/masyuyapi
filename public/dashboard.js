const $ = id => document.getElementById(id);
let leads = [], currentView = 'overview';

async function api(path, options = {}) {
  const response = await fetch('/api/' + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    cache: 'no-store'
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) $('login').classList.remove('hidden');
    throw Error(data.error || 'İşlem tamamlanamadı');
  }
  return data;
}

function cell(row, text) {
  const td = document.createElement('td');
  td.textContent = text;
  row.append(td);
  return td;
}

function render() {
  const searchVal = ($('search')?.value || '').toLocaleLowerCase('tr');
  const filterVal = $('filter')?.value || '';
  
  const filtered = leads.filter(l => 
    (!filterVal || l.status === filterVal) &&
    [l.name, l.phone, l.email, l.message, l.service, l.city].join(' ').toLocaleLowerCase('tr').includes(searchVal)
  );

  $('total').textContent = leads.length;
  $('new').textContent = leads.filter(l => l.status === 'Yeni').length;
  $('active').textContent = leads.filter(l => ['Görüşülüyor', 'Teklif İletildi'].includes(l.status)).length;
  $('done').textContent = leads.filter(l => l.status === 'Tamamlandı').length;

  // Render full table
  const tbody = $('rows');
  if (tbody) {
    tbody.replaceChildren();
    for (const lead of filtered) {
      const tr = document.createElement('tr');
      cell(tr, lead.name);
      cell(tr, lead.service || 'Genel talep');
      cell(tr, lead.date);
      const statusTd = cell(tr, '');
      const select = document.createElement('select');
      select.setAttribute('aria-label', lead.name + ' talep durumu');
      for (const value of ['Yeni', 'Görüşülüyor', 'Teklif İletildi', 'Tamamlandı']) {
        select.add(new Option(value, value, false, value === lead.status));
      }
      select.onchange = async () => {
        try {
          await api('leads/' + lead.id, { method: 'PATCH', body: JSON.stringify({ status: select.value }) });
          await refresh();
        } catch (e) {
          alert(e.message);
          select.value = lead.status;
        }
      };
      statusTd.append(select);

      const actionTd = cell(tr, '');
      const btn = document.createElement('button');
      btn.textContent = 'Detay ↗';
      btn.onclick = () => {
        $('detail').textContent = `Müşteri: ${lead.name}\nTelefon: ${lead.phone}\nE-posta: ${lead.email || '-'}\nŞehir: ${lead.city || '-'}\nKonu / Hizmet: ${lead.service || '-'}\nTarih: ${lead.date}\nDurum: ${lead.status}\n\nMesaj:\n${lead.message}`;
        $('dialog').showModal();
      };
      actionTd.append(btn);
      tbody.append(tr);
    }
    const emptyEl = $('empty');
    if (emptyEl) emptyEl.classList.toggle('hidden', filtered.length > 0);
  }

  // Render Overview Recent 5 Leads
  const ovTbody = $('overviewRows');
  if (ovTbody) {
    ovTbody.replaceChildren();
    const recent = leads.slice(0, 5);
    for (const lead of recent) {
      const tr = document.createElement('tr');
      cell(tr, lead.name);
      cell(tr, lead.service || 'Genel talep');
      cell(tr, lead.date);
      const statusBadge = cell(tr, lead.status);
      statusBadge.style.fontWeight = '600';
      if (lead.status === 'Yeni') statusBadge.style.color = 'var(--gold)';
      else if (lead.status === 'Tamamlandı') statusBadge.style.color = '#6fd3a0';
      ovTbody.append(tr);
    }
    const ovEmpty = $('overviewEmpty');
    if (ovEmpty) ovEmpty.classList.toggle('hidden', recent.length > 0);
  }
}

async function refresh() {
  try {
    leads = await api('leads');
    render();
    if ($('connection')) $('connection').textContent = 'Güncel · ' + new Date().toLocaleTimeString('tr-TR');
  } catch (e) {
    if ($('connection')) $('connection').textContent = e.message;
  }
}

function switchView(viewName) {
  currentView = viewName;
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === viewName));

  const overview = $('overviewSection');
  const leadsSec = $('leadsSection');
  const mailSec = $('mailSection');

  if (overview) overview.classList.toggle('hidden', viewName !== 'overview');
  if (leadsSec) leadsSec.classList.toggle('hidden', viewName !== 'leads');
  if (mailSec) mailSec.classList.toggle('hidden', viewName !== 'mail');

  if (viewName === 'overview') {
    $('heading').textContent = 'İşlerinize yukarıdan bakın.';
    $('intro').textContent = 'Tüm müşteri görüşmeleriniz ve sistem özeti tek bir merkezde.';
  } else if (viewName === 'leads') {
    $('heading').textContent = 'Gelen Talepler & CRM';
    $('intro').textContent = 'Web sitenizdeki iletişim, teklif ve bülten formlarından gelen tüm mesajlar.';
  } else if (viewName === 'mail') {
    $('heading').textContent = 'Kurumsal E-Posta';
    $('intro').textContent = 'info@masyuyapi.com.tr gelen kutusu (salt okunur).';
    if (typeof window.CK_LOAD_MAIL === 'function') window.CK_LOAD_MAIL();
  }
}

function exportCsv() {
  if (!leads.length) return alert('Dışa aktarılacak talep bulunmuyor.');
  const headers = ['Müşteri', 'Telefon', 'E-Posta', 'Şehir', 'İlgi Alanı / Hizmet', 'Tarih', 'Durum', 'Mesaj'];
  const rows = [headers.join(';')];
  leads.forEach(l => {
    const values = [
      l.name || '',
      l.phone || '',
      l.email || '',
      l.city || '',
      l.service || '',
      l.date || '',
      l.status || '',
      (l.message || '').replace(/"/g, '""').replace(/\r?\n/g, ' ')
    ];
    rows.push(values.map(v => `"${v}"`).join(';'));
  });
  const csvContent = '\uFEFF' + rows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `masyu-talepler-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

document.querySelectorAll('[data-view]').forEach(btn => {
  btn.onclick = () => switchView(btn.dataset.view);
});

if ($('btnGoToLeads')) $('btnGoToLeads').onclick = () => switchView('leads');
if ($('exportCsv')) $('exportCsv').onclick = exportCsv;
if ($('search')) $('search').oninput = render;
if ($('filter')) $('filter').onchange = render;
if ($('refresh')) $('refresh').onclick = refresh;
if ($('close')) $('close').onclick = () => $('dialog').close();

$('loginForm').onsubmit = async event => {
  event.preventDefault();
  $('loginError').textContent = '';
  try {
    const user = await api('login', {
      method: 'POST',
      body: JSON.stringify({ email: $('email').value, password: $('password').value })
    });
    $('password').value = '';
    $('user').textContent = user.email;
    $('login').classList.add('hidden');
    await refresh();
  } catch (e) {
    $('loginError').textContent = e.message;
  }
};

$('logout').onclick = async () => {
  await api('logout', { method: 'POST' });
  leads = [];
  render();
  $('login').classList.remove('hidden');
};

api('session').then(user => {
  $('user').textContent = user.email;
  $('login').classList.add('hidden');
  refresh();
}).catch(() => {});

setInterval(() => {
  if ($('login').classList.contains('hidden') && currentView !== 'mail') refresh();
}, 10000);
