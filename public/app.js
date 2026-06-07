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

function initFromUrl() {
  const code = getUrlParam('code');
  if (code && code.length === 6) {
    document.getElementById('inviteCode').value = code.toUpperCase();

    const scanNotice = document.getElementById('scanNotice');
    if (scanNotice) {
      scanNotice.style.display = 'flex';
    }

    const savedName = localStorage.getItem('memberName');
    const joinNameInput = document.getElementById('joinName');
    if (savedName && !joinNameInput.value) {
      joinNameInput.value = savedName;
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
}

document.getElementById('createForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const name = document.getElementById('dinnerName').value.trim();
  const creatorName = document.getElementById('creatorName').value.trim();

  if (!name || !creatorName) {
    showToast('请填写完整信息', 'error');
    return;
  }

  try {
    const res = await fetch('/api/dinners', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, creatorName })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || '创建失败', 'error');
      return;
    }

    const member = data.members[0];
    localStorage.setItem('memberId', member.id);
    localStorage.setItem('memberName', member.name);

    showToast('聚餐创建成功！', 'success');
    setTimeout(() => {
      window.location.href = `/dinner.html?code=${data.inviteCode}&created=1`;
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
    const res = await fetch(`/api/dinners/${inviteCode}/join`, {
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

    showToast(data.isNew ? '加入成功！' : '欢迎回来！', 'success');
    setTimeout(() => {
      window.location.href = `/dinner.html?code=${inviteCode}`;
    }, 800);
  } catch (err) {
    showToast('网络错误，请稍后重试', 'error');
    console.error(err);
  }
});

document.getElementById('inviteCode').addEventListener('input', (e) => {
  e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});

initFromUrl();
