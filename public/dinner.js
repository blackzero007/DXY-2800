let currentDinner = null;
let currentInviteCode = null;
let memberId = localStorage.getItem('memberId');
let memberName = localStorage.getItem('memberName');
let currentQrUrl = '';

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast show ' + type;
  setTimeout(() => {
    toast.className = 'toast';
  }, 3000);
}

function getUrlParam(name) {
  const params = new URLSearchParams(window.location.search);
  return params.get(name);
}

function goBack() {
  window.location.href = '/';
}

function copyInviteCode() {
  if (!currentInviteCode) return;
  navigator.clipboard.writeText(currentInviteCode).then(() => {
    showToast('邀请码已复制', 'success');
  }).catch(() => {
    showToast('复制失败', 'error');
  });
}

async function loadDinner() {
  currentInviteCode = getUrlParam('code');
  if (!currentInviteCode) {
    showToast('缺少邀请码', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}`);
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '加载失败', 'error');
      return;
    }

    currentDinner = data;
    renderDinner();
    loadSettlement();

    const isCreated = getUrlParam('created');
    if (isCreated === '1') {
      setTimeout(() => {
        showQrCode();
      }, 500);
    }
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function renderDinner() {
  document.getElementById('dinnerTitle').textContent = currentDinner.name;
  document.getElementById('inviteCodeDisplay').textContent = currentDinner.inviteCode;

  renderMembers();
  renderExpenses();
  populatePayerSelect();
}

function renderMembers() {
  const list = document.getElementById('memberList');
  document.getElementById('memberCount').textContent = currentDinner.members.length;

  if (currentDinner.members.length === 0) {
    list.innerHTML = '<p class="empty">暂无成员</p>';
    return;
  }

  list.innerHTML = currentDinner.members.map(m => `
    <div class="member-tag ${m.isCreator ? 'creator' : ''}">
      ${m.isCreator ? '<span class="crown">👑</span>' : ''}
      ${escapeHtml(m.name)}
    </div>
  `).join('');
}

function renderExpenses() {
  const list = document.getElementById('expenseList');
  const total = currentDinner.expenses.reduce((sum, e) => sum + e.amount, 0);
  document.getElementById('totalAmount').textContent = total.toFixed(2);

  if (currentDinner.expenses.length === 0) {
    list.innerHTML = '<p class="empty">暂无支出记录</p>';
    return;
  }

  const sorted = [...currentDinner.expenses].sort((a, b) =>
    new Date(b.createdAt) - new Date(a.createdAt)
  );

  list.innerHTML = sorted.map(e => `
    <div class="expense-item">
      <div class="expense-info">
        <div class="desc">${escapeHtml(e.description)}</div>
        <div class="meta">${escapeHtml(e.memberName)} · ${formatDate(e.createdAt)}</div>
      </div>
      <span class="expense-amount">¥${e.amount.toFixed(2)}</span>
      <button class="expense-delete" onclick="deleteExpense('${e.id}')" title="删除">🗑️</button>
    </div>
  `).join('');
}

function populatePayerSelect() {
  const select = document.getElementById('expensePayer');
  select.innerHTML = currentDinner.members.map(m =>
    `<option value="${m.id}" ${m.id === memberId ? 'selected' : ''}>${escapeHtml(m.name)}</option>`
  ).join('');
}

async function loadSettlement() {
  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/settlement`);
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '结算计算失败', 'error');
      return;
    }

    renderSettlement(data);
  } catch (err) {
    console.error(err);
  }
}

function renderSettlement(data) {
  document.getElementById('settlementTotal').textContent = data.totalAmount.toFixed(2);
  document.getElementById('settlementPerPerson').textContent = data.perPerson.toFixed(2);
  document.getElementById('transferCount').textContent = data.transfers.length;

  const balanceList = document.getElementById('balanceList');
  if (data.balances.length === 0) {
    balanceList.innerHTML = '<p class="empty">暂无数据</p>';
  } else {
    balanceList.innerHTML = data.balances.map(b => {
      const balanceClass = b.balance > 0.01 ? 'positive' : (b.balance < -0.01 ? 'negative' : 'zero');
      const balanceText = b.balance > 0.01
        ? `+¥${b.balance.toFixed(2)} (应收)`
        : (b.balance < -0.01
          ? `-¥${Math.abs(b.balance).toFixed(2)} (应付)`
          : `¥0.00`);
      return `
        <div class="balance-item">
          <span class="name">${escapeHtml(b.memberName)}</span>
          <div class="balance-info">
            <div class="balance-amount ${balanceClass}">${balanceText}</div>
            <div class="paid">已垫付: ¥${b.paid.toFixed(2)}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  const transferList = document.getElementById('transferList');
  if (data.transfers.length === 0) {
    transferList.innerHTML = '<p class="empty">暂无转账需求</p>';
  } else {
    transferList.innerHTML = data.transfers.map(t => `
      <div class="transfer-item">
        <span class="from">${escapeHtml(t.from)}</span>
        <span class="arrow">→</span>
        <span class="to">${escapeHtml(t.to)}</span>
        <span class="amount">¥${t.amount.toFixed(2)}</span>
      </div>
    `).join('');
  }
}

document.getElementById('expenseForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const description = document.getElementById('expenseDesc').value.trim();
  const amount = parseFloat(document.getElementById('expenseAmount').value);
  const payerId = document.getElementById('expensePayer').value;

  if (!description || isNaN(amount) || amount <= 0 || !payerId) {
    showToast('请填写完整信息', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId: payerId,
        description,
        amount
      })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '添加失败', 'error');
      return;
    }

    document.getElementById('expenseDesc').value = '';
    document.getElementById('expenseAmount').value = '';

    showToast('支出已添加', 'success');
    loadDinner();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
});

async function deleteExpense(expenseId) {
  if (!confirm('确定要删除这条支出记录吗？')) return;

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/expenses/${expenseId}`, {
      method: 'DELETE'
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '删除失败', 'error');
      return;
    }

    showToast('已删除', 'success');
    loadDinner();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now - date;

  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + '小时前';

  return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
}

async function showQrCode() {
  if (!currentInviteCode) return;

  const modal = document.getElementById('qrModal');
  const qrImage = document.getElementById('qrCodeImage');
  const qrUrlEl = document.getElementById('qrUrl');

  modal.style.display = 'flex';
  qrImage.innerHTML = '<p class="empty">加载中...</p>';

  try {
    const res = await fetch(`/api/dinners/${currentInviteCode}/qrcode`);
    const data = await res.json();

    if (!res.ok) {
      qrImage.innerHTML = '<p class="empty">加载失败</p>';
      showToast(data.error || '生成二维码失败', 'error');
      return;
    }

    currentQrUrl = data.inviteUrl;
    qrImage.innerHTML = `<img src="${data.qrCode}" alt="邀请二维码">`;
    qrUrlEl.textContent = data.inviteUrl;
  } catch (err) {
    qrImage.innerHTML = '<p class="empty">加载失败</p>';
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

function closeQrModal() {
  document.getElementById('qrModal').style.display = 'none';
}

function copyQrUrl() {
  if (!currentQrUrl) return;
  navigator.clipboard.writeText(currentQrUrl).then(() => {
    showToast('邀请链接已复制', 'success');
  }).catch(() => {
    showToast('复制失败', 'error');
  });
}

window.addEventListener('click', (e) => {
  const modal = document.getElementById('qrModal');
  if (e.target === modal) {
    closeQrModal();
  }
});

loadDinner();
