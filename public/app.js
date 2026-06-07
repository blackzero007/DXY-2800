let activityTypes = [];
let selectedType = 'dinner';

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

function escapeHtml(text) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

function addToActivityHistory(inviteCode) {
  try {
    let history = JSON.parse(localStorage.getItem('activityHistory') || '[]');
    if (!history.includes(inviteCode)) {
      history.unshift(inviteCode);
      localStorage.setItem('activityHistory', JSON.stringify(history));
    }
  } catch (e) {
    console.error('保存活动历史失败:', e);
  }
}

function getActivityHistory() {
  try {
    return JSON.parse(localStorage.getItem('activityHistory') || '[]');
  } catch (e) {
    return [];
  }
}

function removeFromActivityHistory(inviteCode) {
  try {
    let history = JSON.parse(localStorage.getItem('activityHistory') || '[]');
    history = history.filter(code => code !== inviteCode);
    localStorage.setItem('activityHistory', JSON.stringify(history));
  } catch (e) {
    console.error('移除活动历史失败:', e);
  }
}

async function loadActivityTypes() {
  try {
    const res = await fetch('/api/activity-types');
    const data = await res.json();
    if (res.ok) {
      activityTypes = data;
      renderActivityTypes();
      renderTypeSelect();
      updateExtraFields();
    }
  } catch (err) {
    console.error('加载活动类型失败:', err);
  }
}

function renderActivityTypes() {
  const grid = document.getElementById('activityTypesGrid');
  if (!grid) return;

  grid.innerHTML = activityTypes.map(type => `
    <div class="activity-type-card ${type.type === selectedType ? 'active' : ''}" 
         data-type="${type.type}"
         style="--theme-color: ${type.themeColor}">
      <div class="activity-type-icon">${type.icon}</div>
      <div class="activity-type-info">
        <h3>${type.name}</h3>
        <p>${type.description}</p>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.activity-type-card').forEach(card => {
    card.addEventListener('click', () => {
      selectedType = card.dataset.type;
      renderActivityTypes();
      document.getElementById('createActivityType').value = selectedType;
      updateExtraFields();
      updateCreateButtonStyle();
    });
  });
}

function renderTypeSelect() {
  const select = document.getElementById('createActivityType');
  if (!select) return;

  select.innerHTML = activityTypes.map(type =>
    `<option value="${type.type}" ${type.type === selectedType ? 'selected' : ''}>
      ${type.icon} ${type.name}
    </option>`
  ).join('');

  select.addEventListener('change', (e) => {
    selectedType = e.target.value;
    renderActivityTypes();
    updateExtraFields();
    updateCreateButtonStyle();
  });
}

function updateExtraFields() {
  const container = document.getElementById('extraFieldsContainer');
  if (!container) return;

  const type = activityTypes.find(t => t.type === selectedType);
  if (!type || !type.fields || type.fields.length === 0) {
    container.innerHTML = '';
    return;
  }

  container.innerHTML = type.fields.map(field => `
    <div class="form-group">
      <label for="extra_${field.name}">${field.label}${field.required ? '' : ' (选填)'}</label>
      <input type="${field.type || 'text'}" 
             id="extra_${field.name}" 
             name="${field.name}"
             placeholder="${field.placeholder || ''}"
             ${field.required ? 'required' : ''}>
    </div>
  `).join('');
}

function updateCreateButtonStyle() {
  const type = activityTypes.find(t => t.type === selectedType);
  const btn = document.getElementById('createBtn');
  if (type && btn) {
    btn.style.background = type.gradient;
  }
}

function getExtraFieldsValues() {
  const type = activityTypes.find(t => t.type === selectedType);
  if (!type || !type.fields || type.fields.length === 0) {
    return {};
  }

  const values = {};
  type.fields.forEach(field => {
    const el = document.getElementById(`extra_${field.name}`);
    if (el && el.value) {
      values[field.name] = el.value.trim();
    }
  });
  return values;
}

async function autoJoinActivity(inviteCode, memberName) {
  const scanNotice = document.getElementById('scanNotice');
  if (scanNotice) {
    scanNotice.className = 'scan-notice loading';
    scanNotice.innerHTML = `
      <span class="scan-icon">⏳</span>
      <div class="scan-text">
        <strong>正在加入活动...</strong>
        <p>以 "${escapeHtml(memberName)}" 的身份自动加入</p>
      </div>
    `;
    scanNotice.style.display = 'flex';
  }

  try {
    const res = await fetch(`/api/activities/${inviteCode}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberName })
    });

    const data = await res.json();

    if (!res.ok) {
      showManualJoinUI(inviteCode, memberName, data.error || '加入失败');
      return;
    }

    localStorage.setItem('memberId', data.member.id);
    localStorage.setItem('memberName', data.member.name);
    addToActivityHistory(inviteCode);

    if (scanNotice) {
      scanNotice.className = 'scan-notice success';
      scanNotice.innerHTML = `
        <span class="scan-icon">✅</span>
        <div class="scan-text">
          <strong>加入成功！</strong>
          <p>正在跳转活动详情页...</p>
        </div>
      `;
    }

    showToast(data.isNew ? '加入成功！' : '欢迎回来！', 'success');
    setTimeout(() => {
      window.location.href = `/activity.html?code=${inviteCode}`;
    }, 600);
  } catch (err) {
    showManualJoinUI(inviteCode, memberName, '网络错误，请稍后重试');
    console.error(err);
  }
}

function showManualJoinUI(inviteCode, memberName, errorMsg) {
  const scanNotice = document.getElementById('scanNotice');
  if (scanNotice) {
    scanNotice.className = 'scan-notice';
    scanNotice.innerHTML = `
      <span class="scan-icon">📱</span>
      <div class="scan-text">
        <strong>扫码加入活动</strong>
        <p>邀请码已自动填入，请在下方输入你的姓名，点击"加入活动"即可</p>
      </div>
    `;
    scanNotice.style.display = 'flex';
  }

  document.getElementById('inviteCode').value = inviteCode.toUpperCase();
  const joinNameInput = document.getElementById('joinName');
  if (memberName) {
    joinNameInput.value = memberName;
  }

  if (errorMsg) {
    showToast(errorMsg, 'error');
  }

  setTimeout(() => {
    joinNameInput.focus();
    if (joinNameInput.value) {
      joinNameInput.select();
    }

    const joinCard = document.querySelector('.card:nth-child(3)');
    if (joinCard) {
      joinCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      joinCard.style.animation = 'pulse 2s ease-in-out';
    }
  }, 300);
}

function initFromUrl() {
  const code = getUrlParam('code');
  if (code && code.length === 6) {
    const inviteCode = code.toUpperCase();
    const savedName = localStorage.getItem('memberName');

    if (savedName) {
      autoJoinActivity(inviteCode, savedName);
    } else {
      showManualJoinUI(inviteCode, '');
    }
  }
}

document.getElementById('createForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const name = document.getElementById('activityName').value.trim();
  const creatorName = document.getElementById('creatorName').value.trim();
  const extraFields = getExtraFieldsValues();

  if (!name || !creatorName) {
    showToast('请填写完整信息', 'error');
    return;
  }

  try {
    const res = await fetch('/api/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        type: selectedType,
        name, 
        creatorName,
        extraFields 
      })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '创建失败', 'error');
      return;
    }

    const member = data.members[0];
    localStorage.setItem('memberId', member.id);
    localStorage.setItem('memberName', member.name);
    addToActivityHistory(data.inviteCode);

    showToast('活动创建成功！', 'success');
    setTimeout(() => {
      window.location.href = `/activity.html?code=${data.inviteCode}&created=1`;
    }, 800);
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
});

document.getElementById('joinForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const inviteCode = document.getElementById('inviteCode').value.trim().toUpperCase();
  const memberName = document.getElementById('joinName').value.trim();

  if (!inviteCode || !memberName) {
    showToast('请填写完整信息', 'error');
    return;
  }

  if (inviteCode.length !== 6) {
    showToast('邀请码为6位', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/activities/${inviteCode}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberName })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '加入失败', 'error');
      return;
    }

    localStorage.setItem('memberId', data.member.id);
    localStorage.setItem('memberName', data.member.name);
    addToActivityHistory(inviteCode);

    showToast(data.isNew ? '加入成功！' : '欢迎回来！', 'success');
    setTimeout(() => {
      window.location.href = `/activity.html?code=${inviteCode}`;
    }, 800);
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
});

document.getElementById('inviteCode').addEventListener('input', (e) => {
  e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});

loadActivityTypes();
initFromUrl();
