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

let ocrItems = [];

function showOcrModal() {
  const modal = document.getElementById('ocrModal');
  modal.style.display = 'flex';
  resetOcrModal();
}

function closeOcrModal() {
  document.getElementById('ocrModal').style.display = 'none';
}

function resetOcrModal() {
  ocrItems = [];
  document.getElementById('ocrUploadArea').style.display = 'flex';
  document.getElementById('ocrPreviewArea').style.display = 'none';
  document.getElementById('ocrLoading').style.display = 'none';
  document.getElementById('ocrResultArea').style.display = 'none';
  document.getElementById('ocrFileInput').value = '';
}

function retakePhoto() {
  document.getElementById('ocrUploadArea').style.display = 'flex';
  document.getElementById('ocrPreviewArea').style.display = 'none';
  document.getElementById('ocrResultArea').style.display = 'none';
  document.getElementById('ocrFileInput').value = '';
}

function handleOcrFileSelect(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('请选择图片文件', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    const img = document.getElementById('ocrPreviewImg');
    img.src = e.target.result;

    document.getElementById('ocrUploadArea').style.display = 'none';
    document.getElementById('ocrPreviewArea').style.display = 'block';
    document.getElementById('ocrResultArea').style.display = 'none';

    performOcr(e.target.result);
  };
  reader.readAsDataURL(file);
}

async function performOcr(imageData) {
  document.getElementById('ocrLoading').style.display = 'flex';
  document.getElementById('ocrResultArea').style.display = 'none';

  try {
    const res = await fetch('/api/ocr/receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: imageData })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '识别失败', 'error');
      document.getElementById('ocrLoading').style.display = 'none';
      return;
    }

    ocrItems = data.items.map(item => ({
      description: item.description,
      amount: item.amount,
      selected: true
    }));

    renderOcrResults(data);

    document.getElementById('ocrLoading').style.display = 'none';
    document.getElementById('ocrPreviewArea').style.display = 'none';
    document.getElementById('ocrResultArea').style.display = 'block';
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    document.getElementById('ocrLoading').style.display = 'none';
    console.error(err);
  }
}

function renderOcrResults(data) {
  document.getElementById('ocrTotalAmount').textContent = data.total.toFixed(2);
  document.getElementById('ocrMerchant').textContent = data.merchant || '';
  document.getElementById('ocrDate').textContent = data.date || '';

  const itemsList = document.getElementById('ocrItemsList');
  itemsList.innerHTML = ocrItems.map((item, index) => `
    <div class="ocr-item" data-index="${index}">
      <label class="ocr-item-checkbox">
        <input type="checkbox" ${item.selected ? 'checked' : ''} onchange="toggleOcrItem(${index})">
      </label>
      <div class="ocr-item-info">
        <input type="text" class="ocr-item-desc" value="${escapeHtml(item.description)}" onchange="updateOcrItemDesc(${index}, this.value)">
      </div>
      <div class="ocr-item-amount">
        <span class="currency">¥</span>
        <input type="number" class="ocr-item-amount-input" step="0.01" min="0.01" value="${item.amount.toFixed(2)}" onchange="updateOcrItemAmount(${index}, this.value)">
      </div>
    </div>
  `).join('');

  updateOcrTotal();
}

function toggleOcrItem(index) {
  ocrItems[index].selected = !ocrItems[index].selected;
  updateOcrTotal();
}

function updateOcrItemDesc(index, value) {
  ocrItems[index].description = value.trim();
}

function updateOcrItemAmount(index, value) {
  const amount = parseFloat(value);
  if (!isNaN(amount) && amount > 0) {
    ocrItems[index].amount = amount;
    updateOcrTotal();
  }
}

function updateOcrTotal() {
  const selectedItems = ocrItems.filter(item => item.selected);
  const total = selectedItems.reduce((sum, item) => sum + item.amount, 0);
  document.getElementById('ocrTotalAmount').textContent = total.toFixed(2);
}

async function addOcrItemsToExpenses() {
  const selectedItems = ocrItems.filter(item => item.selected && item.description && item.amount > 0);

  if (selectedItems.length === 0) {
    showToast('请至少选择一个项目', 'error');
    return;
  }

  const payerId = document.getElementById('expensePayer').value;
  if (!payerId) {
    showToast('请先选择垫付人', 'error');
    return;
  }

  try {
    for (const item of selectedItems) {
      const res = await fetch(`/api/dinners/${currentInviteCode}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: payerId,
          description: item.description,
          amount: item.amount
        })
      });

      if (!res.ok) {
        const data = await res.json();
        showToast(`添加"${item.description}"失败: ${data.error}`, 'error');
        return;
      }
    }

    showToast(`成功添加 ${selectedItems.length} 项支出`, 'success');
    closeOcrModal();
    loadDinner();
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
}

window.addEventListener('click', (e) => {
  const ocrModal = document.getElementById('ocrModal');
  if (e.target === ocrModal) {
    closeOcrModal();
  }
});

document.getElementById('ocrFileInput').addEventListener('change', handleOcrFileSelect);

loadDinner();
