const STORAGE_KEY = 'pocket-ledger-transactions-v1';
const THEME_KEY = 'pocket-ledger-theme-v1';
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const dateFormatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const form = document.querySelector('#transaction-form');
const list = document.querySelector('#transaction-list');
const formMessage = document.querySelector('#form-message');
const searchInput = document.querySelector('#search-input');
let activeFilter = 'all';
let transactions = loadTransactions();

function loadTransactions() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((item) => item && typeof item.id === 'string' && typeof item.description === 'string' && Number.isInteger(item.amountCents) && item.amountCents > 0 && ['income', 'expense'].includes(item.type) && typeof item.category === 'string' && typeof item.date === 'string') : [];
  } catch {
    return [];
  }
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

function formatMoney(cents) {
  return currency.format(cents / 100);
}

function formatDate(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return dateFormatter.format(new Date(year, month - 1, day));
}

function getLocalDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function renderSummary() {
  const income = transactions.filter(({ type }) => type === 'income').reduce((total, { amountCents }) => total + amountCents, 0);
  const expenses = transactions.filter(({ type }) => type === 'expense').reduce((total, { amountCents }) => total + amountCents, 0);
  document.querySelector('#income-total').textContent = formatMoney(income);
  document.querySelector('#expense-total').textContent = formatMoney(expenses);
  document.querySelector('#balance-total').textContent = formatMoney(income - expenses);
  document.querySelector('#transaction-count').textContent = transactions.length;
}

function createTransactionRow(transaction) {
  const row = document.createElement('article');
  row.className = 'transaction-row';

  const mark = document.createElement('span');
  mark.className = 'transaction-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = transaction.category.slice(0, 1).toUpperCase();

  const copy = document.createElement('div');
  copy.className = 'transaction-copy';
  const name = document.createElement('p');
  name.className = 'transaction-name';
  name.textContent = transaction.description;
  const meta = document.createElement('div');
  meta.className = 'transaction-meta';
  const category = document.createElement('span');
  category.textContent = transaction.category;
  const date = document.createElement('span');
  date.textContent = formatDate(transaction.date);
  meta.append(category, date);
  copy.append(name, meta);

  const amount = document.createElement('span');
  amount.className = `transaction-amount ${transaction.type}`;
  amount.textContent = `${transaction.type === 'income' ? '+' : '−'}${formatMoney(transaction.amountCents)}`;

  const remove = document.createElement('button');
  remove.className = 'delete-button';
  remove.type = 'button';
  remove.dataset.deleteId = transaction.id;
  remove.setAttribute('aria-label', `Delete ${transaction.description}`);
  remove.title = 'Delete transaction';
  remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" /></svg>';

  row.append(mark, copy, amount, remove);
  return row;
}

function renderTransactions() {
  const query = searchInput.value.trim().toLowerCase();
  const visible = transactions
    .filter(({ type }) => activeFilter === 'all' || type === activeFilter)
    .filter(({ description, category }) => `${description} ${category}`.toLowerCase().includes(query))
    .sort((first, second) => second.date.localeCompare(first.date) || second.createdAt - first.createdAt);

  list.replaceChildren();
  if (visible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    const mark = document.createElement('span');
    mark.className = 'empty-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = query || activeFilter !== 'all' ? '⌕' : '＋';
    const heading = document.createElement('h3');
    heading.textContent = query || activeFilter !== 'all' ? 'No matching transactions' : 'Your ledger starts here';
    const message = document.createElement('p');
    message.textContent = query || activeFilter !== 'all' ? 'Try another search or filter.' : 'Add your first entry to see your money take shape.';
    empty.append(mark, heading, message);
    list.append(empty);
    return;
  }

  const rows = visible.map(createTransactionRow);
  list.append(...rows);
}

function renderCategories() {
  const totals = transactions
    .filter(({ type }) => type === 'expense')
    .reduce((categories, transaction) => {
      categories.set(transaction.category, (categories.get(transaction.category) || 0) + transaction.amountCents);
      return categories;
    }, new Map());
  const sorted = [...totals.entries()].sort((first, second) => second[1] - first[1]).slice(0, 4);
  const chart = document.querySelector('#category-chart');
  chart.replaceChildren();

  if (sorted.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'category-empty';
    empty.textContent = 'Your expense categories will show up here.';
    chart.append(empty);
    return;
  }

  const highest = sorted[0][1];
  sorted.forEach(([category, amount]) => {
    const row = document.createElement('div');
    row.className = 'category-row';
    const info = document.createElement('div');
    info.className = 'category-info';
    const name = document.createElement('span');
    name.className = 'category-name';
    name.textContent = category;
    const value = document.createElement('span');
    value.className = 'category-value';
    value.textContent = formatMoney(amount);
    info.append(name, value);
    const track = document.createElement('div');
    track.className = 'category-track';
    track.setAttribute('role', 'img');
    track.setAttribute('aria-label', `${category}: ${Math.round((amount / highest) * 100)} percent of highest spending category`);
    const fill = document.createElement('div');
    fill.className = 'category-fill';
    fill.style.width = `${Math.max(8, (amount / highest) * 100)}%`;
    track.append(fill);
    row.append(info, track);
    chart.append(row);
  });
}

function renderMonthlyChart() {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => new Date(now.getFullYear(), now.getMonth() - 5 + index, 1));
  const totalsByMonth = new Map(months.map((month) => [
    `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`,
    { income: 0, expense: 0 },
  ]));

  transactions.forEach(({ date, type, amountCents }) => {
    const monthKey = date.slice(0, 7);
    const totals = totalsByMonth.get(monthKey);
    if (totals) totals[type] += amountCents;
  });

  const highest = Math.max(1, ...[...totalsByMonth.values()].flatMap(({ income, expense }) => [income, expense]));
  const chart = document.querySelector('#monthly-chart');
  chart.replaceChildren();
  const hasActivity = [...totalsByMonth.values()].some(({ income, expense }) => income > 0 || expense > 0);

  if (!hasActivity) {
    const emptyNote = document.createElement('p');
    emptyNote.className = 'chart-empty-note';
    emptyNote.textContent = 'Add transactions to see your monthly cash flow.';
    chart.append(emptyNote);
  }

  months.forEach((month) => {
    const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
    const { income, expense } = totalsByMonth.get(monthKey);
    const column = document.createElement('div');
    column.className = 'month-column';
    column.setAttribute('role', 'img');
    column.setAttribute('aria-label', `${new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(month)}: income ${formatMoney(income)}, expenses ${formatMoney(expense)}`);

    const bars = document.createElement('div');
    bars.className = 'month-bars';
    bars.setAttribute('aria-hidden', 'true');
    const incomeBar = document.createElement('span');
    incomeBar.className = 'month-bar income-bar';
    incomeBar.style.height = `${Math.max(3, (income / highest) * 100)}%`;
    const expenseBar = document.createElement('span');
    expenseBar.className = 'month-bar expense-bar';
    expenseBar.style.height = `${Math.max(3, (expense / highest) * 100)}%`;
    bars.append(incomeBar, expenseBar);

    const label = document.createElement('span');
    label.className = 'month-label-chart';
    label.textContent = new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(month);
    column.append(bars, label);
    chart.append(column);
  });
}

function render() {
  renderSummary();
  renderTransactions();
  renderCategories();
  renderMonthlyChart();
}

function clearErrors() {
  document.querySelectorAll('.field-error').forEach((element) => { element.textContent = ''; });
  document.querySelectorAll('[aria-invalid="true"]').forEach((element) => element.removeAttribute('aria-invalid'));
}

function showFieldError(fieldName, message) {
  const field = form.elements[fieldName];
  field.setAttribute('aria-invalid', 'true');
  document.querySelector(`#${fieldName}-error`).textContent = message;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  clearErrors();
  formMessage.textContent = '';
  formMessage.classList.remove('error');

  const data = new FormData(form);
  const description = String(data.get('description') || '').trim();
  const amount = Number(data.get('amount'));
  const amountCents = Math.round(amount * 100);
  const date = String(data.get('date') || '');
  let firstInvalidField;

  if (!description) {
    showFieldError('description', 'Add a description.');
    firstInvalidField ||= form.elements.description;
  }
  if (!Number.isFinite(amount) || amountCents <= 0) {
    showFieldError('amount', 'Enter an amount greater than zero.');
    firstInvalidField ||= form.elements.amount;
  }
  if (!date) {
    formMessage.textContent = 'Choose a date for this transaction.';
    formMessage.classList.add('error');
    firstInvalidField ||= form.elements.date;
  } else if (date > getLocalDate()) {
    formMessage.textContent = 'The date cannot be in the future.';
    formMessage.classList.add('error');
    firstInvalidField ||= form.elements.date;
  }

  if (firstInvalidField) {
    firstInvalidField.focus();
    return;
  }

  transactions.push({
    id: crypto.randomUUID(),
    description,
    amountCents,
    type: String(data.get('type')),
    category: String(data.get('category')),
    date,
    createdAt: Date.now(),
  });
  saveTransactions();
  render();
  form.reset();
  form.elements.date.value = getLocalDate();
  form.elements.description.focus();
  formMessage.textContent = 'Transaction added.';
});

list.addEventListener('click', (event) => {
  const button = event.target.closest('[data-delete-id]');
  if (!button) return;
  transactions = transactions.filter(({ id }) => id !== button.dataset.deleteId);
  saveTransactions();
  render();
});

document.querySelectorAll('[data-filter]').forEach((button) => {
  button.addEventListener('click', () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach((filterButton) => {
      const selected = filterButton === button;
      filterButton.classList.toggle('is-active', selected);
      filterButton.setAttribute('aria-pressed', String(selected));
    });
    renderTransactions();
  });
});

searchInput.addEventListener('input', renderTransactions);

document.querySelector('#export-button').addEventListener('click', () => {
  if (transactions.length === 0) {
    formMessage.textContent = 'Add a transaction before exporting.';
    formMessage.classList.add('error');
    form.elements.description.focus();
    return;
  }
  const escapeCsv = (value) => `"${String(value).replaceAll('"', '""')}"`;
  const rows = [
    ['Description', 'Amount (INR)', 'Type', 'Category', 'Date'],
    ...transactions.map(({ description, amountCents, type, category, date }) => [description, (amountCents / 100).toFixed(2), type, category, date]),
  ];
  const csv = rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pocket-ledger-${getLocalDate()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
});

const themeToggle = document.querySelector('#theme-toggle');
function setTheme(isDark) {
  document.body.classList.toggle('dark-mode', isDark);
  themeToggle.setAttribute('aria-label', `Switch to ${isDark ? 'light' : 'dark'} mode`);
  themeToggle.title = `Switch to ${isDark ? 'light' : 'dark'} mode`;
}
setTheme(localStorage.getItem(THEME_KEY) === 'dark');
themeToggle.addEventListener('click', () => {
  const isDark = !document.body.classList.contains('dark-mode');
  setTheme(isDark);
  localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
});

document.querySelector('#month-label').textContent = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date());
form.elements.date.value = getLocalDate();
render();