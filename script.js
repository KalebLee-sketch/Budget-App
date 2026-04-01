const STORAGE_KEY = 'kaleb-budget-tracker-v3';
const PRIVACY_KEY = 'kaleb-budget-privacy-v1';
const SESSION_KEY = 'kaleb-budget-session-v1';
let privacySettings = loadPrivacySettings();
let lockTimer = null;
let sessionUnlocked = sessionStorage.getItem(SESSION_KEY) === 'unlocked';
const defaultCategories = [
  'Paycheck', 'Side Hustle', 'Food', 'Gas', 'Truck', 'Truck Repairs', 'Gym', 'Bills', 'Savings',
  'Debt', 'Shopping', 'Fun', 'Rent', 'Flight School', 'Insurance', 'Transfer', 'Business', 'Other'
];

const defaultData = {
  categories: [...defaultCategories],
  accounts: [
    { id: crypto.randomUUID(), name: 'Chase Checking', type: 'checking', startingBalance: 0 },
    { id: crypto.randomUUID(), name: 'Wells Fargo Savings', type: 'savings', startingBalance: 0 },
    { id: crypto.randomUUID(), name: 'Ally Savings', type: 'savings', startingBalance: 0 }
  ],
  goals: [
    { id: crypto.randomUUID(), name: 'Truck Fund', target: 3000, saved: 0, weekly: 200 },
    { id: crypto.randomUUID(), name: 'Emergency Fund', target: 1000, saved: 0, weekly: 100 },
    { id: crypto.randomUUID(), name: 'Flight School Fund', target: 10000, saved: 0, weekly: 150 }
  ],
  debts: [
    { id: crypto.randomUUID(), name: 'Debt Balance', balance: 3800, rate: 0, minimum: 100, extraWeekly: 100 }
  ],
  budgets: [
    { id: crypto.randomUUID(), category: 'Food', limit: 90 },
    { id: crypto.randomUUID(), category: 'Gas', limit: 80 },
    { id: crypto.randomUUID(), category: 'Truck', limit: 150 }
  ],
  quickButtons: [
    { id: crypto.randomUUID(), label: '+$20 Gas', description: 'Gas', amount: 20, type: 'expense', category: 'Gas', accountId: null },
    { id: crypto.randomUUID(), label: '+$10 Food', description: 'Food', amount: 10, type: 'expense', category: 'Food', accountId: null },
    { id: crypto.randomUUID(), label: '+$200 Job', description: 'Side Job', amount: 200, type: 'income', category: 'Side Hustle', accountId: null }
  ],
  paycheckSplit: { truck: 200, emergency: 100, flight: 150, debt: 100 },
  recurring: [],
  transactions: []
};

let deferredPrompt = null;
let data = loadData();


function loadPrivacySettings() {
  const saved = localStorage.getItem(PRIVACY_KEY);
  if (!saved) return { enabled: false, owner: 'Kaleb', pinHash: '', autoLockMinutes: 15 };
  try {
    const parsed = JSON.parse(saved);
    return {
      enabled: !!parsed.enabled,
      owner: parsed.owner || 'Kaleb',
      pinHash: parsed.pinHash || '',
      autoLockMinutes: Number(parsed.autoLockMinutes) || 15
    };
  } catch {
    return { enabled: false, owner: 'Kaleb', pinHash: '', autoLockMinutes: 15 };
  }
}
function savePrivacySettings() { localStorage.setItem(PRIVACY_KEY, JSON.stringify(privacySettings)); }
async function hashPin(pin) {
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(pin)));
  return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function lockApp({ hard = false } = {}) {
  if (!privacySettings.enabled) return;
  sessionUnlocked = false;
  sessionStorage.removeItem(SESSION_KEY);
  if (hard) clearTimeout(lockTimer);
  document.body.classList.add('locked');
  const overlay = $('privacyOverlay');
  if (overlay) {
    overlay.classList.remove('hidden');
    const msg = $('privacyOverlayMessage');
    if (msg) msg.textContent = `Enter your PIN to unlock ${privacySettings.owner || 'your'} budget.`;
    const input = $('unlockPin');
    if (input) setTimeout(() => input.focus(), 50);
  }
}
function unlockApp() {
  sessionUnlocked = true;
  sessionStorage.setItem(SESSION_KEY, 'unlocked');
  document.body.classList.remove('locked');
  $('privacyOverlay')?.classList.add('hidden');
  const input = $('unlockPin'); if (input) input.value = '';
  armAutoLock();
}
function armAutoLock() {
  clearTimeout(lockTimer);
  if (!privacySettings.enabled || !sessionUnlocked) return;
  lockTimer = setTimeout(() => lockApp(), Math.max(1, Number(privacySettings.autoLockMinutes) || 15) * 60 * 1000);
}
function updatePrivacyStatus() {
  const status = $('privacyStatus');
  if (!status) return;
  if (!privacySettings.enabled) {
    status.textContent = 'No privacy lock set yet.';
    return;
  }
  status.textContent = `${privacySettings.owner || 'Owner'} lock is on. Auto locks after ${privacySettings.autoLockMinutes} minute${privacySettings.autoLockMinutes === 1 ? '' : 's'}.`;
  if ($('ownerName')) $('ownerName').value = privacySettings.owner || '';
  if ($('autoLockMinutes')) $('autoLockMinutes').value = String(privacySettings.autoLockMinutes || 15);
}
function injectPrivacyOverlay() {
  const overlay = document.createElement('div');
  overlay.id = 'privacyOverlay';
  overlay.className = 'privacy-overlay hidden';
  overlay.innerHTML = `
    <div class="privacy-card">
      <div class="brand compact-brand">
        <div class="brand-icon">$</div>
        <div>
          <h2>Private Budget</h2>
          <p id="privacyOverlayMessage">Enter your PIN to unlock your budget.</p>
        </div>
      </div>
      <form id="unlockForm" class="form-grid compact top-gap">
        <div>
          <label>PIN</label>
          <input type="password" id="unlockPin" inputmode="numeric" maxlength="12" placeholder="Enter PIN" required>
        </div>
        <div class="actions-row">
          <button type="submit" class="primary-btn">Unlock</button>
        </div>
      </form>
      <div class="item-sub top-gap">This keeps casual people out on your device. For real online account security later, we would connect the site to a backend login.</div>
    </div>`;
  document.body.appendChild(overlay);
}
async function setupPrivacyUI() {
  injectPrivacyOverlay();
  updatePrivacyStatus();
  if (privacySettings.enabled && !sessionUnlocked) lockApp({ hard: true });
  if (privacySettings.enabled && sessionUnlocked) unlockApp();

  $('privacyForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const owner = $('ownerName').value.trim() || 'Kaleb';
    const pin = $('privacyPin').value.trim();
    const minutes = Number($('autoLockMinutes').value || 15);
    if (!pin || pin.length < 4) {
      alert('Use at least a 4 digit PIN.');
      return;
    }
    privacySettings = { enabled: true, owner, pinHash: await hashPin(pin), autoLockMinutes: minutes };
    savePrivacySettings();
    $('privacyPin').value = '';
    updatePrivacyStatus();
    unlockApp();
    alert('Privacy lock saved.');
  });

  $('removePrivacyBtn')?.addEventListener('click', () => {
    if (!privacySettings.enabled) return;
    if (!confirm('Remove the privacy lock?')) return;
    privacySettings = { enabled: false, owner: privacySettings.owner || 'Kaleb', pinHash: '', autoLockMinutes: 15 };
    savePrivacySettings();
    sessionStorage.removeItem(SESSION_KEY);
    sessionUnlocked = false;
    document.body.classList.remove('locked');
    $('privacyOverlay')?.classList.add('hidden');
    updatePrivacyStatus();
    alert('Privacy lock removed.');
  });

  $('lockNowBtn')?.addEventListener('click', () => lockApp({ hard: true }));

  $('unlockForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = $('unlockPin').value.trim();
    if (!privacySettings.enabled) return;
    const hash = await hashPin(pin);
    if (hash !== privacySettings.pinHash) {
      alert('Wrong PIN.');
      $('unlockPin').value = '';
      return;
    }
    unlockApp();
  });

  ['click','keydown','touchstart','mousemove','scroll'].forEach(eventName => {
    window.addEventListener(eventName, () => {
      if (sessionUnlocked) armAutoLock();
    }, { passive: true });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && privacySettings.enabled && sessionUnlocked) armAutoLock();
  });
}

function loadData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return structuredClone(defaultData);
  try {
    const parsed = JSON.parse(saved);
    parsed.categories ||= [...defaultCategories];
    parsed.accounts ||= [];
    parsed.goals ||= [];
    parsed.debts ||= [];
    parsed.budgets ||= [];
    parsed.quickButtons ||= [];
    parsed.paycheckSplit ||= { truck: 0, emergency: 0, flight: 0, debt: 0 };
    parsed.recurring ||= [];
    parsed.transactions ||= [];
    return parsed;
  } catch {
    return structuredClone(defaultData);
  }
}
function saveData() { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
const $ = (id) => document.getElementById(id);
function money(v) { return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(v)||0); }
function todayISO() { return new Date().toISOString().split('T')[0]; }
function datePretty(d) { return new Date(d + 'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}); }
function byNewest(a,b) { const diff = new Date(b.date) - new Date(a.date); return diff || (b.createdAt||'').localeCompare(a.createdAt||''); }
function getEmptyState() { return $('emptyStateTemplate').content.firstElementChild.cloneNode(true); }
function getAccount(id) { return data.accounts.find(a => a.id === id); }
function getGoal(id) { return data.goals.find(g => g.id === id); }
function getGoalSaved(goalId) {
  const goal = getGoal(goalId);
  if (!goal) return 0;
  let total = Number(goal.saved) || 0;
  data.transactions.forEach(t => {
    if (t.goalId !== goalId) return;
    const amt = Number(t.amount) || 0;
    if (t.type === 'income') total += amt;
    if (t.type === 'expense') total -= amt;
    if (t.type === 'transfer') total += amt;
  });
  return total;
}
function getAccountBalance(accountId) {
  const account = getAccount(accountId);
  if (!account) return 0;
  let total = Number(account.startingBalance) || 0;
  data.transactions.forEach(t => {
    const amt = Number(t.amount) || 0;
    if (t.type === 'income' && t.accountId === accountId) total += amt;
    if (t.type === 'expense' && t.accountId === accountId) total -= amt;
    if (t.type === 'transfer') {
      if (t.fromAccountId === accountId) total -= amt;
      if (t.toAccountId === accountId) total += amt;
    }
  });
  return total;
}
function getTotals() {
  let income = 0, spending = 0;
  data.transactions.forEach(t => {
    const amt = Number(t.amount) || 0;
    if (t.type === 'income') income += amt;
    if (t.type === 'expense') spending += amt;
  });
  const saved = data.accounts.filter(a => a.type === 'savings').reduce((sum,a) => sum + getAccountBalance(a.id), 0);
  const cashAssets = data.accounts.filter(a => a.type !== 'debt').reduce((sum,a) => sum + getAccountBalance(a.id), 0);
  const debtBal = data.debts.reduce((sum,d) => sum + (Number(d.balance)||0), 0) + data.accounts.filter(a => a.type === 'debt').reduce((sum,a)=>sum+Math.max(getAccountBalance(a.id),0),0);
  return { income, spending, net: income - spending, saved, netWorth: cashAssets - debtBal };
}
function startOfWeek(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff); d.setHours(0,0,0,0); return d;
}
function startOfMonth(dateStr) {
  const d = new Date(dateStr + 'T12:00:00'); d.setDate(1); d.setHours(0,0,0,0); return d;
}
function accountLabel(accountId) { const a = getAccount(accountId); return a ? a.name : 'Unknown'; }
function transactionAccountLabel(t) {
  if (t.type === 'transfer') return `${accountLabel(t.fromAccountId)} → ${accountLabel(t.toAccountId)}`;
  return accountLabel(t.accountId);
}
function fillSelect(select, options, includeBlank=false, blankText='Select') {
  const current = select.value;
  select.innerHTML = '';
  if (includeBlank) {
    const opt = document.createElement('option'); opt.value = ''; opt.textContent = blankText; select.appendChild(opt);
  }
  options.forEach(o => {
    const opt = document.createElement('option');
    opt.value = o.value; opt.textContent = o.label; select.appendChild(opt);
  });
  if ([...select.options].some(opt => opt.value === current)) select.value = current;
}
function fillCategorySelects() {
  const cats = data.categories.map(c => ({ value: c, label: c }));
  ['category','budgetCategory','filterCategory','recurringCategory','quickCategory'].forEach(id => {
    const select = $(id); if (!select) return;
    if (id === 'filterCategory') fillSelect(select, cats, true, 'All Categories');
    else fillSelect(select, cats);
  });
  $('category').value ||= 'Paycheck';
  $('budgetCategory').value ||= 'Food';
  $('recurringCategory').value ||= 'Paycheck';
}
function fillAccountSelects() {
  const accounts = data.accounts.map(a => ({ value: a.id, label: `${a.name} (${a.type})` }));
  ['account','transferFrom','transferTo','recurringAccount','recurringFrom','recurringTo','quickAccount'].forEach(id => {
    const el = $(id); if (!el) return; fillSelect(el, accounts, false);
  });
  data.quickButtons.forEach(btn => { if (!btn.accountId && data.accounts[0]) btn.accountId = data.accounts[0].id; });
}
function fillGoalSelects() {
  const goals = data.goals.map(g => ({ value: g.id, label: g.name }));
  fillSelect($('goalLink'), goals, true, 'No goal bucket');
  fillSelect($('recurringGoalLink'), goals, true, 'No goal bucket');
}
function updateTransactionFormMode() {
  const type = $('type').value;
  $('singleAccountWrap').classList.toggle('hidden', type === 'transfer');
  $('transferFromWrap').classList.toggle('hidden', type !== 'transfer');
  $('transferToWrap').classList.toggle('hidden', type !== 'transfer');
  if (type === 'transfer') $('category').value = 'Transfer';
}
function updateRecurringFormMode() {
  const type = $('recurringType').value;
  $('recurringSingleAccountWrap').classList.toggle('hidden', type === 'transfer');
  $('recurringFromWrap').classList.toggle('hidden', type !== 'transfer');
  $('recurringToWrap').classList.toggle('hidden', type !== 'transfer');
  if (type === 'transfer') $('recurringCategory').value = 'Transfer';
}
function renderTransactionCard(t) {
  const div = document.createElement('div'); div.className = 'item-card';
  const amountLabel = t.type === 'expense' ? `-${money(t.amount)}` : t.type === 'income' ? `+${money(t.amount)}` : money(t.amount);
  const goal = t.goalId ? getGoal(t.goalId)?.name || 'Goal' : '';
  div.innerHTML = `
    <div class="item-row">
      <div>
        <strong>${t.description}</strong>
        <div class="item-sub">${datePretty(t.date)} · ${t.category} · ${transactionAccountLabel(t)}${goal ? ` · ${goal}` : ''}</div>
      </div>
      <div style="text-align:right">
        <div class="badge ${t.type}">${t.type}</div>
        <strong class="amount ${t.type}">${amountLabel}</strong>
      </div>
    </div>
    ${t.notes ? `<div class="item-sub">${t.notes}</div>` : ''}`;
  return div;
}
function renderDashboard() {
  const totals = getTotals();
  $('totalIncome').textContent = money(totals.income);
  $('totalSpending').textContent = money(totals.spending);
  $('netCashFlow').textContent = money(totals.net);
  $('totalSaved').textContent = money(totals.saved);
  $('netWorth').textContent = money(totals.netWorth);
  $('forecast30').textContent = money(getForecast().endingCash);

  const recentWrap = $('recentTransactions'); recentWrap.innerHTML = '';
  const recent = [...data.transactions].sort(byNewest).slice(0, 6);
  if (!recent.length) recentWrap.appendChild(getEmptyState());
  recent.forEach(t => recentWrap.appendChild(renderTransactionCard(t)));

  const balances = $('accountBalances'); balances.innerHTML = '';
  if (!data.accounts.length) balances.appendChild(getEmptyState());
  data.accounts.forEach(account => {
    const bal = getAccountBalance(account.id);
    const div = document.createElement('div'); div.className = 'item-card';
    div.innerHTML = `<div class="item-row"><div><strong>${account.name}</strong><div class="item-sub">${account.type}</div></div><strong>${money(bal)}</strong></div>`;
    balances.appendChild(div);
  });
  renderGoalProgress($('goalProgress'));
}
function renderTransactionsTable() {
  const tbody = $('transactionsTableBody'); tbody.innerHTML = '';
  const search = $('searchTransactions').value.trim().toLowerCase();
  const filterType = $('filterType').value;
  const filterCategory = $('filterCategory').value;
  const list = [...data.transactions].sort(byNewest).filter(t => {
    const hay = [t.description, t.notes || '', t.category, transactionAccountLabel(t), getGoal(t.goalId)?.name || ''].join(' ').toLowerCase();
    return (!search || hay.includes(search)) && (filterType === 'all' || t.type === filterType) && (filterCategory === 'all' || t.category === filterCategory);
  });
  if (!list.length) {
    const tr = document.createElement('tr'); tr.innerHTML = `<td colspan="9"><div class="empty-state">Nothing here yet.</div></td>`; tbody.appendChild(tr); return;
  }
  list.forEach(t => {
    const tr = document.createElement('tr');
    const amountLabel = t.type === 'expense' ? `-${money(t.amount)}` : t.type === 'income' ? `+${money(t.amount)}` : money(t.amount);
    tr.innerHTML = `
      <td>${datePretty(t.date)}</td>
      <td>${t.description}</td>
      <td><span class="badge ${t.type}">${t.type}</span></td>
      <td>${t.category}</td>
      <td>${transactionAccountLabel(t)}</td>
      <td class="amount ${t.type}">${amountLabel}</td>
      <td>${t.goalId ? (getGoal(t.goalId)?.name || '') : ''}</td>
      <td>${t.notes || ''}</td>
      <td><button class="text-btn" data-delete-id="${t.id}">Delete</button></td>`;
    tbody.appendChild(tr);
  });
}
function renderAccounts() {
  const wrap = $('accountsList'); wrap.innerHTML = '';
  if (!data.accounts.length) return wrap.appendChild(getEmptyState());
  data.accounts.forEach(account => {
    const bal = getAccountBalance(account.id);
    const used = data.transactions.some(t => t.accountId === account.id || t.fromAccountId === account.id || t.toAccountId === account.id);
    const div = document.createElement('div'); div.className = 'item-card';
    div.innerHTML = `
      <div class="item-row">
        <div><strong>${account.name}</strong><div class="item-sub">${account.type} · starting ${money(account.startingBalance)}</div></div>
        <div style="text-align:right"><strong>${money(bal)}</strong><div class="item-sub">current balance</div></div>
      </div>
      <div class="inline-actions top-gap">
        ${used ? '<button class="ghost-btn small-btn" disabled>Has transactions</button>' : `<button class="text-btn" data-delete-account="${account.id}">Delete</button>`}
      </div>`;
    wrap.appendChild(div);
  });
}
function estimateGoalDate(goal) {
  const saved = getGoalSaved(goal.id), weekly = Number(goal.weekly) || 0, remaining = Math.max(0, (Number(goal.target)||0) - saved);
  if (remaining <= 0) return 'Done';
  if (weekly <= 0) return 'No weekly plan';
  const weeks = Math.ceil(remaining / weekly); const d = new Date(); d.setDate(d.getDate() + weeks*7);
  return d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
}
function renderGoalProgress(target) {
  target.innerHTML = '';
  if (!data.goals.length) return target.appendChild(getEmptyState());
  data.goals.forEach(goal => {
    const saved = getGoalSaved(goal.id); const targetAmount = Number(goal.target)||0; const pct = targetAmount ? Math.min(100, (saved/targetAmount)*100) : 0;
    const div = document.createElement('div'); div.className = 'item-card';
    div.innerHTML = `
      <div class="item-row"><div><strong>${goal.name}</strong><div class="item-sub">${money(saved)} of ${money(targetAmount)} · weekly ${money(goal.weekly || 0)}</div></div><strong>${pct.toFixed(0)}%</strong></div>
      <div class="progress-wrap"><div class="progress-bar ${pct > 100 ? 'over' : ''}" style="width:${Math.min(100, pct)}%"></div></div>
      <div class="item-sub">Estimated finish: ${estimateGoalDate(goal)}</div>`;
    target.appendChild(div);
  });
}
function payoffMonths(debt) {
  const bal = Number(debt.balance)||0; const monthly = (Number(debt.minimum)||0) + (Number(debt.extraWeekly)||0)*4.33;
  if (bal <= 0) return 0; if (monthly <= 0) return Infinity; return Math.ceil(bal / monthly);
}
function renderDebts() {
  const wrap = $('debtList'); wrap.innerHTML = '';
  if (!data.debts.length) return wrap.appendChild(getEmptyState());
  data.debts.forEach(d => {
    const months = payoffMonths(d); const progress = 100 - Math.min(100, ((Number(d.balance)||0) / Math.max(Number(d.balance)||0, 1))*100);
    const div = document.createElement('div'); div.className = 'item-card';
    div.innerHTML = `
      <div class="item-row"><div><strong>${d.name}</strong><div class="item-sub">APR ${Number(d.rate)||0}% · minimum ${money(d.minimum||0)} · extra ${money(d.extraWeekly||0)}/week</div></div><strong>${money(d.balance)}</strong></div>
      <div class="progress-wrap"><div class="progress-bar" style="width:${Math.max(6, progress)}%"></div></div>
      <div class="item-row"><div class="item-sub">Estimated payoff: ${months === Infinity ? 'No payoff set' : `${months} month(s)`}</div><button class="text-btn" data-delete-debt="${d.id}">Delete</button></div>`;
    wrap.appendChild(div);
  });
}
function getCurrentWeekExpensesByCategory() {
  const start = startOfWeek(todayISO());
  const end = new Date(start); end.setDate(end.getDate()+7);
  const totals = {};
  data.transactions.forEach(t => {
    const date = new Date(t.date + 'T12:00:00');
    if (t.type !== 'expense' || date < start || date >= end) return;
    totals[t.category] = (totals[t.category] || 0) + (Number(t.amount)||0);
  });
  return totals;
}
function renderBudgets() {
  const wrap = $('budgetList'); wrap.innerHTML = '';
  if (!data.budgets.length) return wrap.appendChild(getEmptyState());
  const weekTotals = getCurrentWeekExpensesByCategory();
  data.budgets.forEach(b => {
    const spent = weekTotals[b.category] || 0; const pct = b.limit ? (spent / b.limit) * 100 : 0;
    let alert = 'Good'; let cls = '';
    if (pct >= 100) { alert = 'Over budget'; cls = 'red'; }
    else if (pct >= 80) { alert = 'Close to limit'; cls = ''; }
    const div = document.createElement('div'); div.className = 'item-card';
    div.innerHTML = `
      <div class="item-row"><div><strong>${b.category}</strong><div class="item-sub">Spent ${money(spent)} of ${money(b.limit)}</div></div><div class="alert ${cls}">${alert}</div></div>
      <div class="progress-wrap"><div class="progress-bar ${pct > 100 ? 'over' : ''}" style="width:${Math.min(100, pct)}%"></div></div>`;
    wrap.appendChild(div);
  });
}
function nextOccurrence(start, frequency, afterDate) {
  let next = new Date(start + 'T12:00:00');
  const after = new Date(afterDate + 'T12:00:00');
  while (next <= after) {
    if (frequency === 'weekly') next.setDate(next.getDate() + 7);
    else if (frequency === 'biweekly') next.setDate(next.getDate() + 14);
    else next.setMonth(next.getMonth() + 1);
  }
  return next;
}
function getRecurringDueItems(untilDate = todayISO()) {
  return data.recurring.filter(r => new Date((r.nextRun || r.startDate) + 'T12:00:00') <= new Date(untilDate + 'T12:00:00'));
}
function applyRecurringItem(item) {
  const date = item.nextRun || item.startDate;
  const tx = {
    id: crypto.randomUUID(), description: item.description, amount: Number(item.amount), type: item.type, category: item.category,
    accountId: item.accountId || null, fromAccountId: item.fromAccountId || null, toAccountId: item.toAccountId || null,
    goalId: item.goalId || '', date, notes: `Recurring · ${item.frequency}`, createdAt: new Date().toISOString()
  };
  data.transactions.push(tx);
  const nextDate = nextOccurrence(date, item.frequency, date).toISOString().split('T')[0];
  item.nextRun = nextDate;
}
function runDueRecurring() {
  const due = getRecurringDueItems();
  if (!due.length) return false;
  due.forEach(applyRecurringItem);
  saveData();
  return true;
}
function renderRecurring() {
  const wrap = $('recurringList'); wrap.innerHTML = '';
  if (!data.recurring.length) return wrap.appendChild(getEmptyState());
  data.recurring.forEach(r => {
    const div = document.createElement('div'); div.className = 'item-card';
    const route = r.type === 'transfer' ? `${accountLabel(r.fromAccountId)} → ${accountLabel(r.toAccountId)}` : accountLabel(r.accountId);
    div.innerHTML = `
      <div class="item-row"><div><strong>${r.description}</strong><div class="item-sub">${r.frequency} · next ${datePretty(r.nextRun || r.startDate)} · ${route}</div></div><strong>${money(r.amount)}</strong></div>
      <div class="item-row top-gap"><div class="item-sub">${r.category}${r.goalId ? ` · ${getGoal(r.goalId)?.name || ''}` : ''}</div><button class="text-btn" data-delete-recurring="${r.id}">Delete</button></div>`;
    wrap.appendChild(div);
  });
}
function getDateRangeSummary(startDate) {
  let income = 0, expenses = 0;
  const start = startDate; const end = new Date(start); if (start.getDate() === 1) end.setMonth(end.getMonth()+1); else end.setDate(end.getDate()+7);
  data.transactions.forEach(t => {
    const d = new Date(t.date + 'T12:00:00'); if (d < start || d >= end) return;
    const amt = Number(t.amount)||0; if (t.type === 'income') income += amt; if (t.type === 'expense') expenses += amt;
  });
  return { income, expenses, net: income - expenses };
}
function renderReportBox(el, summary) {
  el.innerHTML = `
    <div class="report-line"><span>Income</span><strong>${money(summary.income)}</strong></div>
    <div class="report-line"><span>Expenses</span><strong>${money(summary.expenses)}</strong></div>
    <div class="report-line"><span>Net</span><strong>${money(summary.net)}</strong></div>`;
}
function getForecast() {
  const today = new Date(todayISO() + 'T12:00:00');
  const end = new Date(today); end.setDate(end.getDate() + 30);
  const currentCash = data.accounts.filter(a => a.type !== 'debt').reduce((sum,a)=>sum+getAccountBalance(a.id),0);
  let incoming = 0, outgoing = 0;
  data.recurring.forEach(r => {
    let next = new Date((r.nextRun || r.startDate) + 'T12:00:00');
    while (next <= end) {
      const amt = Number(r.amount)||0;
      if (r.type === 'income') incoming += amt;
      if (r.type === 'expense') outgoing += amt;
      if (r.frequency === 'weekly') next.setDate(next.getDate()+7);
      else if (r.frequency === 'biweekly') next.setDate(next.getDate()+14);
      else next.setMonth(next.getMonth()+1);
    }
  });
  return { currentCash, incoming, outgoing, endingCash: currentCash + incoming - outgoing };
}
function renderForecastBox() {
  const f = getForecast();
  $('forecastBox').innerHTML = `
    <div class="report-line"><span>Current cash</span><strong>${money(f.currentCash)}</strong></div>
    <div class="report-line"><span>Upcoming recurring income</span><strong>${money(f.incoming)}</strong></div>
    <div class="report-line"><span>Upcoming recurring bills</span><strong>${money(f.outgoing)}</strong></div>
    <div class="report-line"><span>Projected cash in 30 days</span><strong>${money(f.endingCash)}</strong></div>`;
}
function renderSplitSummary() {
  const split = data.paycheckSplit || { truck:0, emergency:0, flight:0, debt:0 };
  const total = Object.values(split).reduce((s,v)=>s+(Number(v)||0),0);
  $('splitSummary').innerHTML = `
    <div class="item-card"><div class="item-row"><div><strong>Weekly split total</strong><div class="item-sub">Truck ${money(split.truck||0)} · Emergency ${money(split.emergency||0)} · Flight ${money(split.flight||0)} · Debt ${money(split.debt||0)}</div></div><strong>${money(total)}</strong></div></div>`;
  $('splitTruck').value = split.truck || '';
  $('splitEmergency').value = split.emergency || '';
  $('splitFlight').value = split.flight || '';
  $('splitDebt').value = split.debt || '';
}
function renderCategoryBreakdown() {
  const wrap = $('categoryReport'); wrap.innerHTML = '';
  const totals = {};
  data.transactions.forEach(t => { if (t.type === 'expense') totals[t.category] = (totals[t.category] || 0) + (Number(t.amount)||0); });
  const entries = Object.entries(totals).sort((a,b)=>b[1]-a[1]);
  if (!entries.length) return wrap.appendChild(getEmptyState());
  entries.forEach(([cat, amt]) => {
    const div = document.createElement('div'); div.className = 'item-card';
    div.innerHTML = `<div class="item-row"><strong>${cat}</strong><strong>${money(amt)}</strong></div>`;
    wrap.appendChild(div);
  });
}
function drawPieChart() {
  const canvas = $('spendingChart'); const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const totals = {};
  data.transactions.forEach(t => { if (t.type === 'expense') totals[t.category] = (totals[t.category] || 0) + (Number(t.amount)||0); });
  const entries = Object.entries(totals).sort((a,b)=>b[1]-a[1]);
  if (!entries.length) {
    ctx.fillStyle = '#94a3b8'; ctx.font = '20px Arial'; ctx.textAlign = 'center'; ctx.fillText('No expense data yet', canvas.width/2, canvas.height/2); return;
  }
  const colors = ['#38bdf8','#22c55e','#f59e0b','#ef4444','#8b5cf6','#ec4899','#14b8a6','#f97316','#6366f1','#84cc16'];
  const total = entries.reduce((s,[,v])=>s+v,0);
  let start = -Math.PI/2; const cx = 170, cy = 170, radius = 120;
  entries.forEach(([cat,val], index) => {
    const slice = (val/total) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx,cy); ctx.arc(cx,cy,radius,start,start+slice); ctx.closePath(); ctx.fillStyle = colors[index % colors.length]; ctx.fill();
    start += slice;
  });
  ctx.beginPath(); ctx.fillStyle = '#111827'; ctx.arc(cx,cy,58,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 18px Arial'; ctx.textAlign = 'center'; ctx.fillText('Spending', cx, cy-4);
  ctx.font = '14px Arial'; ctx.fillText(money(total), cx, cy+18);
  let legendY = 18;
  entries.slice(0,7).forEach(([cat,val], index) => {
    ctx.fillStyle = colors[index % colors.length]; ctx.fillRect(300, legendY, 14, 14);
    ctx.fillStyle = '#f8fafc'; ctx.font = '12px Arial'; ctx.textAlign = 'left'; ctx.fillText(`${cat} ${money(val)}`, 322, legendY+12);
    legendY += 24;
  });
}
function renderQuickButtons() {
  const wrap = $('quickButtons'); wrap.innerHTML = '';
  if (!data.quickButtons.length) return wrap.appendChild(getEmptyState());
  data.quickButtons.forEach(btn => {
    const accountId = btn.accountId || data.accounts[0]?.id;
    const button = document.createElement('button'); button.className = 'quick-btn';
    button.innerHTML = `<strong>${btn.label}</strong><div class="item-sub">${btn.category} · ${accountLabel(accountId)}</div>`;
    button.addEventListener('click', () => {
      addTransaction({ description: btn.description || btn.label, amount: btn.amount, type: btn.type, category: btn.category, accountId, date: todayISO(), notes: 'Quick add' });
    });
    wrap.appendChild(button);
  });
}
function renderAll() {
  $('dateLabel').textContent = new Date().toLocaleDateString('en-US',{weekday:'long', month:'long', day:'numeric', year:'numeric'});
  fillCategorySelects(); fillAccountSelects(); fillGoalSelects(); updateTransactionFormMode(); updateRecurringFormMode();
  renderDashboard(); renderTransactionsTable(); renderAccounts(); renderGoalProgress($('goalsList')); renderDebts(); renderBudgets(); renderRecurring();
  renderReportBox($('monthSummary'), getDateRangeSummary(startOfMonth(todayISO())));
  renderReportBox($('weekSummary'), getDateRangeSummary(startOfWeek(todayISO())));
  renderForecastBox(); renderSplitSummary(); renderCategoryBreakdown(); drawPieChart(); renderQuickButtons();
}
function addTransaction(tx) {
  if (tx.type === 'transfer' && tx.fromAccountId === tx.toAccountId) return alert('Transfer from and to cannot be the same account.');
  data.transactions.push({ id: crypto.randomUUID(), ...tx, goalId: tx.goalId || '', createdAt: new Date().toISOString() });
  saveData(); renderAll();
}
function deleteTransaction(id) { data.transactions = data.transactions.filter(t => t.id !== id); saveData(); renderAll(); }
function deleteAccount(id) { data.accounts = data.accounts.filter(a => a.id !== id); saveData(); renderAll(); }
function deleteRecurring(id) { data.recurring = data.recurring.filter(r => r.id !== id); saveData(); renderAll(); }
function deleteDebt(id) { data.debts = data.debts.filter(d => d.id !== id); saveData(); renderAll(); }
function applyDemoData() {
  if (!data.accounts.length) return;
  data.accounts.forEach(a => a.startingBalance = 0);
  const chase = data.accounts.find(a => a.name.includes('Chase')) || data.accounts[0];
  const wells = data.accounts.find(a => a.name.includes('Wells')) || data.accounts[1] || data.accounts[0];
  const ally = data.accounts.find(a => a.name.includes('Ally')) || data.accounts[2] || data.accounts[0];
  chase.startingBalance = 900;
  data.transactions = [
    { id: crypto.randomUUID(), description: 'Move to savings', amount: 300, type: 'transfer', category: 'Transfer', fromAccountId: chase.id, toAccountId: wells.id, date: todayISO(), notes: 'Example transfer', goalId: data.goals[0]?.id || '', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), description: 'Weekly paycheck', amount: 950, type: 'income', category: 'Paycheck', accountId: chase.id, date: todayISO(), notes: '', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), description: 'Gas fill up', amount: 55, type: 'expense', category: 'Gas', accountId: chase.id, date: todayISO(), notes: '', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), description: 'Gym membership', amount: 30, type: 'expense', category: 'Gym', accountId: chase.id, date: todayISO(), notes: '', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), description: 'Move to flight school', amount: 125, type: 'transfer', category: 'Transfer', fromAccountId: chase.id, toAccountId: ally.id, date: todayISO(), notes: '', goalId: data.goals[2]?.id || '', createdAt: new Date().toISOString() }
  ];
  data.recurring = [
    { id: crypto.randomUUID(), description: 'Weekly paycheck', amount: 950, type: 'income', category: 'Paycheck', accountId: chase.id, frequency: 'weekly', startDate: todayISO(), nextRun: todayISO(), goalId: '' },
    { id: crypto.randomUUID(), description: 'Gym', amount: 30, type: 'expense', category: 'Gym', accountId: chase.id, frequency: 'monthly', startDate: todayISO(), nextRun: todayISO(), goalId: '' },
    { id: crypto.randomUUID(), description: 'Savings move', amount: 100, type: 'transfer', category: 'Transfer', fromAccountId: chase.id, toAccountId: wells.id, frequency: 'weekly', startDate: todayISO(), nextRun: todayISO(), goalId: data.goals[1]?.id || '' }
  ];
  saveData(); renderAll();
}
function exportData() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = 'money-command-data.json'; a.click(); URL.revokeObjectURL(url);
}
function importData(file) {
  const reader = new FileReader();
  reader.onload = () => { try { data = JSON.parse(reader.result); saveData(); renderAll(); } catch { alert('Invalid file.'); } };
  reader.readAsText(file);
}
function setDeviceText() {
  const isPhone = window.matchMedia('(max-width: 980px)').matches;
  $('devicePill').textContent = isPhone ? 'Phone view detected' : 'Desktop view detected';
}
function setupPWA() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferredPrompt = e; $('installBtn').classList.remove('hidden');
  });
  $('installBtn').addEventListener('click', async () => {
    if (!deferredPrompt) return alert('To get install prompts, host this site online and open it in your browser.');
    deferredPrompt.prompt(); deferredPrompt = null; $('installBtn').classList.add('hidden');
  });
}
function bindEvents() {
  document.querySelectorAll('.nav-btn').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active'); $(btn.dataset.view).classList.add('active'); $('viewTitle').textContent = btn.textContent;
    $('sidebar').classList.remove('open');
  }));
  $('mobileMenuBtn').addEventListener('click', ()=> $('sidebar').classList.toggle('open'));
  $('type').addEventListener('change', updateTransactionFormMode);
  $('recurringType').addEventListener('change', updateRecurringFormMode);
  $('transactionDate').value = todayISO(); $('recurringStart').value = todayISO();

  $('transactionForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const type = $('type').value;
    const tx = {
      description: $('description').value.trim(), amount: Number($('amount').value), type, category: $('category').value,
      date: $('transactionDate').value, notes: $('notes').value.trim(), goalId: $('goalLink').value || ''
    };
    if (type === 'transfer') { tx.fromAccountId = $('transferFrom').value; tx.toAccountId = $('transferTo').value; }
    else tx.accountId = $('account').value;
    addTransaction(tx); e.target.reset(); $('transactionDate').value = todayISO(); $('goalLink').value = '';
  });

  $('accountForm').addEventListener('submit', (e) => {
    e.preventDefault();
    data.accounts.push({ id: crypto.randomUUID(), name: $('accountName').value.trim(), type: $('accountType').value, startingBalance: Number($('startingBalance').value || 0) });
    saveData(); renderAll(); e.target.reset();
  });

  $('goalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    data.goals.push({ id: crypto.randomUUID(), name: $('goalName').value.trim(), target: Number($('goalTarget').value), saved: Number($('goalSaved').value || 0), weekly: Number($('goalWeekly').value || 0) });
    saveData(); renderAll(); e.target.reset();
  });

  $('debtForm').addEventListener('submit', (e) => {
    e.preventDefault();
    data.debts.push({ id: crypto.randomUUID(), name: $('debtName').value.trim(), balance: Number($('debtBalance').value||0), rate: Number($('debtRate').value||0), minimum: Number($('debtMinimum').value||0), extraWeekly: Number($('debtExtra').value||0) });
    saveData(); renderAll(); e.target.reset();
  });

  $('budgetForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const category = $('budgetCategory').value; const existing = data.budgets.find(b => b.category === category);
    if (existing) existing.limit = Number($('budgetLimit').value||0);
    else data.budgets.push({ id: crypto.randomUUID(), category, limit: Number($('budgetLimit').value||0) });
    saveData(); renderAll(); e.target.reset();
  });

  $('recurringForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const type = $('recurringType').value;
    const item = {
      id: crypto.randomUUID(), description: $('recurringDescription').value.trim(), amount: Number($('recurringAmount').value), type,
      category: $('recurringCategory').value, frequency: $('recurringFrequency').value, startDate: $('recurringStart').value,
      nextRun: $('recurringStart').value, goalId: $('recurringGoalLink').value || ''
    };
    if (type === 'transfer') { item.fromAccountId = $('recurringFrom').value; item.toAccountId = $('recurringTo').value; }
    else item.accountId = $('recurringAccount').value;
    data.recurring.push(item); saveData(); renderAll(); e.target.reset(); $('recurringStart').value = todayISO();
  });

  $('runRecurringBtn').addEventListener('click', () => { const ran = runDueRecurring(); renderAll(); alert(ran ? 'Recurring items added.' : 'No recurring items due today.'); });
  $('splitForm').addEventListener('submit', (e) => {
    e.preventDefault();
    data.paycheckSplit = { truck: Number($('splitTruck').value||0), emergency: Number($('splitEmergency').value||0), flight: Number($('splitFlight').value||0), debt: Number($('splitDebt').value||0) };
    saveData(); renderAll();
  });
  $('categoryForm').addEventListener('submit', (e) => {
    e.preventDefault(); const name = $('newCategory').value.trim(); if (name && !data.categories.includes(name)) data.categories.push(name); saveData(); renderAll(); e.target.reset();
  });
  $('quickButtonForm').addEventListener('submit', (e) => {
    e.preventDefault();
    data.quickButtons.push({ id: crypto.randomUUID(), label: $('quickLabel').value.trim(), description: $('quickDescription').value.trim(), amount: Number($('quickAmount').value), type: $('quickType').value, category: $('quickCategory').value, accountId: $('quickAccount').value });
    saveData(); renderAll(); e.target.reset();
  });
  $('openQuickConfigBtn').addEventListener('click', () => {
    document.querySelector('[data-view="settings"]').click();
  });

  $('searchTransactions').addEventListener('input', renderTransactionsTable);
  $('filterType').addEventListener('change', renderTransactionsTable);
  $('filterCategory').addEventListener('change', renderTransactionsTable);
  $('transactionsTableBody').addEventListener('click', (e) => { const id = e.target.dataset.deleteId; if (id) deleteTransaction(id); });
  $('accountsList').addEventListener('click', (e) => { const id = e.target.dataset.deleteAccount; if (id) deleteAccount(id); });
  $('recurringList').addEventListener('click', (e) => { const id = e.target.dataset.deleteRecurring; if (id) deleteRecurring(id); });
  $('debtList').addEventListener('click', (e) => { const id = e.target.dataset.deleteDebt; if (id) deleteDebt(id); });

  $('exportDataBtn').addEventListener('click', exportData);
  $('importDataInput').addEventListener('change', (e) => { const file = e.target.files[0]; if (file) importData(file); });
  $('seedDemoBtn').addEventListener('click', applyDemoData);
  $('resetDataBtn').addEventListener('click', () => { if (confirm('Reset everything?')) { data = structuredClone(defaultData); saveData(); renderAll(); } });

  window.addEventListener('resize', setDeviceText);
}

setDeviceText();
setupPWA();
bindEvents();
setupPrivacyUI();
runDueRecurring();
renderAll();
