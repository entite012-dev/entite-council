'use strict';

(() => {
  const cards = {
    emperor: { title: 'The Emperor', glyph: '♜', description: 'The name behind the throne.', image: 'the card/249a30ad2382ff978e27c2c5772437f1.jpg' },
    strength: { title: 'Strength', glyph: '♌', description: 'The abilities forged through practice.', image: 'the card/ea07e893f770d9510cdc63af5dc8f72f.jpg' },
    time: { title: 'Time', glyph: '⌛', description: 'The work that shaped the path.', image: 'the card/cd7004a59b6f6679b8618f7bbcd06705.jpg' },
    'honored-one': { title: 'The Honored One', glyph: '☼', description: 'The qualities others remember.', image: 'the card/145ce0b75f2e44d07631419484dd6e4c.jpg' },
    'the-star': { title: 'The Star', glyph: '✶', description: 'Small lights from the things you have made.', image: 'the card/62efaf582e01e1446cafde3408b3758e.jpg' },
    'king-of-stars': { title: 'King of the Stars', glyph: '♛', description: 'The great work at the center of your constellation.', image: 'the card/4671971cee15b779598c1c271056e35e.jpg' }
  };
  const $ = id => document.getElementById(id);
  const esc = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const params = new URLSearchParams(location.search);
  let active = cards[params.get('channel')] ? params.get('channel') : 'emperor';
  let userId = localStorage.getItem('entite-chat-id');
  let me = null;
  let pendingAscii = '';
  let renderedSignature = null;
  let channelState = { members: [], messages: [] };
  let refreshBusy = false;
  const chars = '@%#*+=-:. ';

  async function api(path, method = 'GET', body) {
    const response = await fetch(path, {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
    let data;
    try { data = await response.json(); } catch { data = {}; }
    if (!response.ok) throw new Error(data.error || `Signal error ${response.status}`);
    return data;
  }

  function setConnected(ok, text) {
    $('connection').textContent = ok ? 'CONNECTED' : 'SIGNAL LOST';
    $('connection').classList.toggle('down', !ok);
    $('banner').innerHTML = ok
      ? `<b>LIVE CHANNEL · ${esc(me.name.toUpperCase())}</b> · Shared with everyone connected to this server.`
      : `<b>THE SIGNAL IS BROKEN</b> · ${esc(text || 'Start the ENTITE server, then reload this page.')}`;
    $('send').disabled = !ok;
    $('attach').disabled = !ok;
  }

  function setUser(user) {
    me = user;
    userId = user.id;
    localStorage.setItem('entite-chat-id', user.id);
    $('userName').textContent = user.name;
    $('userAvatar').textContent = user.name.replace('Entite ', '').slice(-2);
    $('myProfile').setAttribute('aria-label', `Open ${user.name} profile`);
  }

  function renderChannels() {
    $('channels').innerHTML = Object.entries(cards).map(([id, card]) =>
      `<button class="channel ${active === id ? 'active' : ''}" data-id="${id}"><span class="glyph">${card.glyph}</span><span class="channel-name">${esc(card.title)}</span><span class="unread">${active === id ? '●' : ''}</span></button>`
    ).join('');
  }

  function renderMessages(messages) {
    const host = $('messages');
    const signature = messages.map(message => message.id).join('|');
    if (signature === renderedSignature) return;
    renderedSignature = signature;
    if (!messages.length) {
      const card = cards[active];
      host.innerHTML = `<div class="empty"><div class="big">${card.glyph}</div><h2>The signal is waiting.</h2><p>No one has sent a transmission in this channel yet. Be the first to speak.</p></div>`;
      return;
    }
    host.innerHTML = '<div class="dayline">TRANSMISSIONS FROM THE VOID</div>' + messages.map(message =>
      `<article class="message ${message.type === 'ascii' ? 'ascii' : ''}"><div class="avatar">${esc(message.userName.replace('Entite ', '').slice(-2))}</div><div><div class="message-head"><span class="message-name">${esc(message.userName)}</span><span class="message-time">${new Date(message.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div><div class="message-body">${esc(message.text)}</div></div></article>`
    ).join('');
    host.scrollTop = host.scrollHeight;
  }

  function renderMembers(members) {
    const markup = members.length ? members.map(user =>
      `<button class="member-button" data-user="${esc(user.id)}"><span class="avatar">${esc(user.name.replace('Entite ', '').slice(-2))}</span><span class="member-meta"><span class="member-name">${esc(user.name)}</span><span class="member-role">${esc(user.role || 'Wanderer')}</span></span><span class="online-dot">●</span></button>`
    ).join('') : '<div class="info-copy">No living signals right now.</div>';
    $('members').innerHTML = markup;
    $('mobileMembers').innerHTML = markup;
  }

  function pixelateCardImage(node, src) {
    node.hidden = false;
    const source = new Image();
    source.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 48;
      canvas.height = 48;
      const context = canvas.getContext('2d');
      context.imageSmoothingEnabled = false;
      context.filter = 'grayscale(1) contrast(2.4) brightness(.58)';
      context.drawImage(source, 0, 0, 48, 48);
      node.src = canvas.toDataURL('image/png');
      node.style.imageRendering = 'pixelated';
    };
    source.onerror = () => { node.hidden = true; };
    source.src = src;
  }

  function render() {
    const card = cards[active];
    $('topTitle').textContent = card.title;
    $('rightTitle').textContent = card.title;
    $('rightDesc').textContent = card.description;
    $('artGlyph').textContent = card.glyph;
    const image = $('cardImage');
    pixelateCardImage(image, card.image);
    renderChannels();
    renderMembers(channelState.members);
    renderMessages(channelState.messages);
  }

  async function refresh() {
    if (!userId || refreshBusy) return;
    refreshBusy = true;
    try {
      channelState = await api(`/api/state?channel=${encodeURIComponent(active)}&user=${encodeURIComponent(userId)}`);
      setConnected(true);
      renderMembers(channelState.members);
      renderMessages(channelState.messages);
    } catch (error) {
      setConnected(false, error.message);
    } finally {
      refreshBusy = false;
    }
  }

  async function join() {
    try {
      const result = await api('/api/join', 'POST', { id: userId });
      setUser(result.user);
      channelState = { members: [], messages: [] };
      renderedSignature = null;
      render();
      await refresh();
      if (window.entiteRetryTimer) { clearInterval(window.entiteRetryTimer); window.entiteRetryTimer = null; }
      if (!window.entiteRefreshTimer) window.entiteRefreshTimer = setInterval(refresh, 1400);
    } catch (error) {
      setConnected(false, error.message);
      if (!window.entiteRetryTimer) window.entiteRetryTimer = setInterval(join, 4000);
    }
  }

  function showToast(message) {
    $('toast').textContent = message;
    $('toast').classList.add('show');
    setTimeout(() => $('toast').classList.remove('show'), 2600);
  }

  async function send() {
    if (!me) return showToast('No signal. You are not connected yet.');
    const text = $('input').value.trim();
    const imageText = pendingAscii;
    if (!text && !imageText) return;
    try {
      if (text) await api('/api/messages', 'POST', { id: userId, channel: active, type: 'text', text: text.slice(0, 2000) });
      if (imageText) await api('/api/messages', 'POST', { id: userId, channel: active, type: 'ascii', text: imageText });
      $('input').value = '';
      resizeInput();
      pendingAscii = '';
      $('imagePreview').classList.remove('open');
      $('previewAscii').textContent = '';
      await refresh();
    } catch (error) { showToast(error.message); }
  }

  function resizeInput() {
    $('input').style.height = '34px';
    $('input').style.height = `${Math.min($('input').scrollHeight, 140)}px`;
  }

  function toAscii(file) {
    if (file.size > 8 * 1024 * 1024) return showToast('Choose an image under 8 MB.');
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const width = 64;
      const height = Math.max(12, Math.round(width * image.height / image.width * 0.48));
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      canvas.width = width;
      canvas.height = height;
      context.filter = 'grayscale(1) contrast(2.1) brightness(.66)';
      context.drawImage(image, 0, 0, width, height);
      const pixels = context.getImageData(0, 0, width, height).data;
      let output = '';
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const index = (y * width + x) * 4;
          const lum = 0.299 * pixels[index] + 0.587 * pixels[index + 1] + 0.114 * pixels[index + 2];
          output += chars[Math.min(chars.length - 1, Math.floor(lum / 256 * chars.length))];
        }
        if (y < height - 1) output += '\n';
      }
      pendingAscii = output;
      $('previewAscii').textContent = output;
      $('imagePreview').classList.add('open');
      URL.revokeObjectURL(url);
      $('input').focus();
    };
    image.onerror = () => { URL.revokeObjectURL(url); showToast('Could not read that image.'); };
    image.src = url;
  }

  function openProfile(user) {
    if (!user) return;
    $('profileName').textContent = user.name;
    $('profileRole').textContent = user.role || 'Wanderer';
    $('profileAbout').textContent = user.about || 'This profile is silent.';
    const isMe = user.id === userId;
    $('profileEditButton').hidden = !isMe;
    $('profileForm').hidden = true;
    $('profileViewActions').hidden = false;
    $('profileRoleInput').value = user.role || '';
    $('profileAboutInput').value = user.about || '';
    $('profileOverlay').classList.add('open');
  }

  async function saveProfile(event) {
    event.preventDefault();
    try {
      const result = await api('/api/profile', 'PUT', {
        id: userId,
        role: $('profileRoleInput').value,
        about: $('profileAboutInput').value
      });
      setUser(result.user);
      $('profileRole').textContent = result.user.role;
      $('profileAbout').textContent = result.user.about;
      $('profileForm').hidden = true;
      $('profileViewActions').hidden = false;
      await refresh();
      showToast('Profile signal updated for everyone.');
    } catch (error) { showToast(error.message); }
  }

  $('channels').addEventListener('click', event => {
    const button = event.target.closest('.channel');
    if (!button || !cards[button.dataset.id]) return;
    active = button.dataset.id;
    history.replaceState(null, '', `?channel=${encodeURIComponent(active)}`);
    channelState = { members: [], messages: [] };
    renderedSignature = null;
    render();
    $('sidebar').classList.remove('open');
    refresh();
  });
  $('members').addEventListener('click', event => {
    const button = event.target.closest('.member-button');
    if (button) openProfile(channelState.members.find(user => user.id === button.dataset.user));
  });
  $('mobileMembers').addEventListener('click', event => {
    const button = event.target.closest('.member-button');
    if (button) openProfile(channelState.members.find(user => user.id === button.dataset.user));
  });
  $('send').addEventListener('click', send);
  $('input').addEventListener('input', resizeInput);
  $('input').addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); }
  });
  $('attach').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', event => {
    const file = event.target.files && event.target.files[0];
    if (file) toAscii(file);
    event.target.value = '';
  });
  $('removeImage').addEventListener('click', () => {
    pendingAscii = '';
    $('imagePreview').classList.remove('open');
  });
  $('myProfile').addEventListener('click', () => openProfile(me));
  $('editProfile').addEventListener('click', () => openProfile(me));
  $('profileEditButton').addEventListener('click', () => {
    $('profileViewActions').hidden = true;
    $('profileForm').hidden = false;
    $('profileRoleInput').focus();
  });
  $('profileForm').addEventListener('submit', saveProfile);
  $('profileCancel').addEventListener('click', () => {
    $('profileForm').hidden = true;
    $('profileViewActions').hidden = false;
  });
  $('profileClose').addEventListener('click', () => $('profileOverlay').classList.remove('open'));
  $('profileOverlay').addEventListener('click', event => {
    if (event.target === $('profileOverlay')) $('profileOverlay').classList.remove('open');
  });
  $('mobileMenu').addEventListener('click', () => $('sidebar').classList.toggle('open'));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      $('sidebar').classList.remove('open');
      $('profileOverlay').classList.remove('open');
    }
  });

  render();
  join();
})();
