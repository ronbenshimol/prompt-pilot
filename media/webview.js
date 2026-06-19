const vscode = acquireVsCodeApi();

const itemsContainer = document.querySelector('.items');
const previewContainer = document.getElementById('previewContainer');
const tokenCountEl = document.getElementById('tokenCount');
const toggleViewBtn = document.getElementById('toggleViewBtn');
const toggleMetaBtn = document.getElementById('toggleMetaBtn');
const instructionModal = document.getElementById('instructionModal');
const instructionInput = document.getElementById('instructionInput');
const addInstructionBtn = document.getElementById('addInstructionBtn');
const cancelBtn = document.getElementById('cancelBtn');
const closeModalBtn = document.getElementById('closeModalBtn');
const promptNameDisplay = document.getElementById('promptNameDisplay');
const editNameBtn = document.getElementById('editNameBtn');
const renameModal = document.getElementById('renameModal');
const renameInput = document.getElementById('renameInput');
const saveRenameBtn = document.getElementById('saveRenameBtn');
const cancelRenameBtn = document.getElementById('cancelRenameBtn');
const closeRenameBtn = document.getElementById('closeRenameBtn');
const historyBtn = document.getElementById('historyBtn');
const historyModal = document.getElementById('historyModal');
const historyList = document.getElementById('historyList');
const closeHistoryBtn = document.getElementById('closeHistoryBtn');
const closeHistoryActionBtn = document.getElementById('closeHistoryActionBtn');

let items = []; // Track added items
let history = [];
let previewMode = 'original';
let showSnippetInfo = true;
let pendingInstructionAfterItemId = undefined;
let currentPromptName = 'Prompt';
let currentPromptId = null;
let lastSavedSnapshot = '';
let autoSaveTimer = null;

window.addEventListener('load', init);

document.getElementById('copyBtn').addEventListener('click', () => {
  if (items.length === 0) {
    showToast('Nothing to copy yet!', false);
    return;
  }
  const fullText = getRawText();
  vscode.postMessage({
    type: 'copyToClipboard',
    text: fullText,
  });
});

toggleViewBtn.addEventListener('click', () => {
  previewMode = previewMode === 'original' ? 'raw' : 'original';
  toggleViewBtn.textContent = previewMode === 'original' ? 'View raw' : 'View original';
  renderPreview();
});

toggleMetaBtn.addEventListener('click', () => {
  showSnippetInfo = !showSnippetInfo;
  toggleMetaBtn.textContent = showSnippetInfo ? 'Hide snippet info' : 'Show snippet info';
  if (previewMode === 'raw') {
    renderPreview();
  }
});

historyBtn.addEventListener('click', openHistoryModal);
closeHistoryBtn.addEventListener('click', closeHistoryModal);
closeHistoryActionBtn.addEventListener('click', closeHistoryModal);
historyModal.addEventListener('click', event => {
  if (event.target === historyModal) {
    closeHistoryModal();
  }
});

editNameBtn.addEventListener('click', openRenameModal);
closeRenameBtn.addEventListener('click', closeRenameModal);
cancelRenameBtn.addEventListener('click', closeRenameModal);
saveRenameBtn.addEventListener('click', () => {
  updatePromptName(renameInput.value.trim());
  closeRenameModal();
});

renameInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    event.preventDefault();
    updatePromptName(renameInput.value.trim());
    closeRenameModal();
  }
});

closeModalBtn.addEventListener('click', closeInstructionModal);
cancelBtn.addEventListener('click', closeInstructionModal);

addInstructionBtn.addEventListener('click', () => {
  const instructionText = instructionInput.value.trim();
  if (!instructionText) {
    showToast('Please enter an instruction');
    return;
  }
  const instructionId = Date.now();
  const instructionItem = {
    id: instructionId,
    type: 'instruction',
    name: 'Instruction',
    ext: 'txt',
    content: instructionText,
  };

  if (pendingInstructionAfterItemId === 'start') {
    items.splice(0, 0, instructionItem);
  } else if (pendingInstructionAfterItemId !== undefined) {
    const index = items.findIndex(item => item.id === pendingInstructionAfterItemId);
    if (index !== -1) {
      items.splice(index + 1, 0, instructionItem);
    } else {
      items.push(instructionItem);
    }
  } else {
    items.push(instructionItem);
  }

  closeInstructionModal();
  renderSidebar();
  renderPreview();
  scheduleAutoSavePrompt();
});

function openInstructionModal(afterItemId = undefined) {
  pendingInstructionAfterItemId = afterItemId;
  instructionInput.value = '';
  instructionModal.classList.add('active');
  instructionInput.focus();
}

function closeInstructionModal() {
  instructionModal.classList.remove('active');
  instructionInput.value = '';
  pendingInstructionAfterItemId = undefined;
}

function updatePromptName(name) {
  currentPromptName = name || 'Prompt';
  promptNameDisplay.textContent = currentPromptName;

  if (currentPromptId) {
    const entry = history.find(entry => entry.id === currentPromptId);
    if (entry) {
      entry.name = currentPromptName;
      persistState();
      renderHistoryList();
      return;
    }
  }

  persistState();
}

function openRenameModal() {
  renameInput.value = currentPromptName && currentPromptName !== 'Prompt' ? currentPromptName : '';
  renameModal.classList.add('active');
  renameInput.focus();
}

function closeRenameModal() {
  renameModal.classList.remove('active');
}

function openHistoryModal() {
  historyModal.classList.add('active');
  renderHistoryList();
}

function closeHistoryModal() {
  historyModal.classList.remove('active');
}

function renderHistoryList() {
  historyList.innerHTML = '';
  if (history.length === 0) {
    const notice = document.createElement('div');
    notice.className = 'history-empty';
    notice.textContent = 'No saved prompts yet. Build a prompt and it will appear here automatically.';
    historyList.appendChild(notice);
    return;
  }

  history.slice().reverse().forEach(entry => {
    const item = document.createElement('div');
    item.className = 'history-entry';

    const info = document.createElement('div');
    info.className = 'history-entry-info';
    info.innerHTML = `<div class="history-entry-title">${entry.name}</div><div class="history-entry-meta">${new Date(entry.createdAt).toLocaleString()}</div>`;

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'history-delete-btn';
    deleteBtn.type = 'button';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', event => {
      event.stopPropagation();
      deleteHistoryEntry(entry.id);
    });

    item.appendChild(info);
    item.appendChild(deleteBtn);
    item.addEventListener('click', () => {
      loadPromptFromHistory(entry.id);
      closeHistoryModal();
    });
    historyList.appendChild(item);
  });
}

function deleteHistoryEntry(id) {
  const index = history.findIndex(entry => entry.id === id);
  if (index === -1) return;

  history.splice(index, 1);
  if (currentPromptId === id) {
    currentPromptId = null;
    currentPromptName = 'Prompt';
    lastSavedSnapshot = '';
  }
  persistState();
  renderHistoryList();
}

function loadPromptFromHistory(id) {
  const entry = history.find(entry => entry.id === id);
  if (!entry) return;

  currentPromptId = entry.id;
  currentPromptName = entry.name;
  items = entry.items.map(item => ({ ...item, id: Date.now() + Math.random() }));
  lastSavedSnapshot = JSON.stringify(entry.items.map(item => ({ type: item.type, name: item.name, ext: item.ext, content: item.content })));
  persistState();
  renderSidebar();
  renderPreview();
}

function init() {
  const persisted = vscode.getState();
  const storedHistory = window.localStorage.getItem('contextPromptHistory');

  if (storedHistory) {
    try {
      history = JSON.parse(storedHistory) || [];
    } catch (err) {
      history = [];
    }
  } else if (persisted?.history) {
    history = persisted.history;
  }

  if (persisted?.items) {
    items = persisted.items.map(item => ({ ...item, id: item.id || Date.now() + Math.random() }));
  }

  if (persisted?.currentPromptName) {
    currentPromptName = persisted.currentPromptName;
  }

  if (persisted?.currentPromptId) {
    currentPromptId = persisted.currentPromptId;
  }

  if (persisted?.lastSavedSnapshot) {
    lastSavedSnapshot = persisted.lastSavedSnapshot;
  }

  promptNameDisplay.textContent = currentPromptName;

  renderPreview();
}

function persistState() {
  const state = {
    history,
    items,
    currentPromptName,
    currentPromptId,
    lastSavedSnapshot,
  };
  vscode.setState(state);
  window.localStorage.setItem('contextPromptHistory', JSON.stringify(history));
}

function scheduleAutoSavePrompt() {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
  }
  autoSaveTimer = setTimeout(() => {
    autoSavePrompt();
  }, 700);
}

function autoSavePrompt() {
  if (!items.length) return;
  const snapshot = JSON.stringify(items.map(item => ({ type: item.type, name: item.name, ext: item.ext, content: item.content })));
  if (snapshot === lastSavedSnapshot) return;

  const generatedName = `Prompt ${history.length + 1}`;
  const name = currentPromptName && currentPromptName !== 'Prompt' ? currentPromptName : generatedName;
  const entryPayload = {
    name,
    updatedAt: Date.now(),
    items: items.map(item => ({ type: item.type, name: item.name, ext: item.ext, content: item.content })),
  };

  if (currentPromptId) {
    const index = history.findIndex(entry => entry.id === currentPromptId);
    if (index !== -1) {
      history[index] = {
        ...history[index],
        ...entryPayload,
      };
    } else {
      history.push({ id: currentPromptId, createdAt: Date.now(), ...entryPayload });
    }
  } else {
    const entry = {
      id: Date.now() + Math.random(),
      createdAt: Date.now(),
      ...entryPayload,
    };
    history.push(entry);
    currentPromptId = entry.id;
  }

  lastSavedSnapshot = snapshot;
  currentPromptName = name;
  persistState();
}

function createInstructionCard(item) {
  const card = document.createElement('div');
  card.className = 'item-card instruction-card';
  card.dataset.itemId = item.id;

  const name = document.createElement('div');
  name.className = 'name';
  name.textContent = '📝 Instruction';

  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = 'instruction';

  const excerpt = document.createElement('div');
  excerpt.className = 'excerpt';
  excerpt.textContent = item.content.slice(0, 200) + (item.content.length > 200 ? '…' : '');
  excerpt.style.marginTop = '6px';
  excerpt.style.whiteSpace = 'pre-wrap';
  excerpt.style.fontSize = '12px';
  excerpt.style.color = 'var(--vscode-editor-foreground)';

  card.appendChild(name);
  card.appendChild(meta);
  card.appendChild(excerpt);

  card.addEventListener('click', () => {
    card.style.outline = '2px solid var(--vscode-focusBorder)';
    setTimeout(() => (card.style.outline = ''), 400);
  });

  return card;
}

window.addEventListener('message', event => {
  const msg = event.data;
  if (msg.type === 'addItem' && msg.payload) {
    addItem(msg.payload);
    if (msg.autoAppend) {
      appendToPreview(msg.payload);
    }
  }
});

function showToast(message, success = true) {
  // lightweight toast using alert for now; could be replaced by a nicer UI
  alert(message);
}

function appendToPreview(payload) {
  // keep existing autoAppend behavior stable; preview is refreshed elsewhere
  previewContainer.scrollTop = previewContainer.scrollHeight;
}

function renderSidebar() {
  itemsContainer.innerHTML = '';
  items.forEach(item => {
    const card = document.createElement('div');
    card.className = 'item-card';
    card.dataset.itemId = item.id;

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = item.name || 'Untitled';

    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = item.type ? `${item.type} • ${item.ext || ''}` : item.ext || '';

    const excerpt = document.createElement('div');
    excerpt.className = 'excerpt';
    excerpt.textContent = item.content.slice(0, 200) + (item.content.length > 200 ? '…' : '');
    excerpt.style.marginTop = '6px';
    excerpt.style.whiteSpace = 'pre-wrap';
    excerpt.style.fontSize = '12px';
    excerpt.style.color = 'var(--vscode-editor-foreground)';

    card.appendChild(name);
    card.appendChild(meta);
    card.appendChild(excerpt);

    card.addEventListener('click', () => {
      card.style.outline = '2px solid var(--vscode-focusBorder)';
      setTimeout(() => (card.style.outline = ''), 400);
    });

    itemsContainer.appendChild(card);
  });
}

function addItem(payload) {
  const itemId = Date.now(); // Simple unique ID
  const itemData = { ...payload, id: itemId };
  items.push(itemData);

  renderSidebar();
  renderPreview();
  scheduleAutoSavePrompt();
}

function removeItem(itemId) {
  items = items.filter(item => item.id !== itemId);
  renderSidebar();
  renderPreview();
  scheduleAutoSavePrompt();
}

function renderPreview() {
  renderSidebar();
  previewContainer.innerHTML = '';

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'preview-empty';
    empty.textContent = 'Add files or code selections to build your prompt';
    previewContainer.appendChild(empty);
    updateTokenCount();
    return;
  }

  if (previewMode === 'raw') {
    renderRawPreview();
    updateTokenCount();
    return;
  }

  const addFirstInstructionBtn = document.createElement('button');
  addFirstInstructionBtn.className = 'add-instruction-btn';
  addFirstInstructionBtn.textContent = '+ Add instruction';
  addFirstInstructionBtn.addEventListener('click', () => {
    openInstructionModal('start');
  });
  previewContainer.appendChild(addFirstInstructionBtn);

  items.forEach((item, index) => {
    if (item.type === 'instruction') {
      // Render instruction item
      const box = document.createElement('div');
      box.className = 'instruction-item';
      box.dataset.itemId = item.id;

      const header = document.createElement('div');
      header.className = 'instruction-item-header';

      const label = document.createElement('div');
      label.className = 'instruction-item-label';
      label.textContent = '📝 Instruction';

      const removeBtn = document.createElement('button');
      removeBtn.className = 'preview-item-remove';
      removeBtn.textContent = '✕';
      removeBtn.title = 'Remove this instruction';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeItem(item.id);
      });

      header.appendChild(label);
      header.appendChild(removeBtn);

      const content = document.createElement('div');
      content.className = 'instruction-item-content';
      content.textContent = item.content;

      box.appendChild(header);
      box.appendChild(content);
      previewContainer.appendChild(box);
    } else {
      // Render file/snippet item
      const box = document.createElement('div');
      box.className = 'preview-item';
      box.dataset.itemId = item.id;

      const header = document.createElement('div');
      header.className = 'preview-item-header';

      const titleWrap = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'preview-item-name';
      title.textContent = item.name || 'Untitled';

      const meta = document.createElement('div');
      meta.className = 'preview-item-meta';
      meta.textContent = item.type ? `${item.type} • ${item.ext || 'text'}` : item.ext || 'text';

      titleWrap.appendChild(title);
      titleWrap.appendChild(meta);

      const removeBtn = document.createElement('button');
      removeBtn.className = 'preview-item-remove';
      removeBtn.textContent = '✕';
      removeBtn.title = 'Remove this item';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeItem(item.id);
      });

      header.appendChild(titleWrap);
      header.appendChild(removeBtn);

      const content = document.createElement('div');
      content.className = 'preview-item-content';
      content.textContent = item.content;

      box.appendChild(header);
      box.appendChild(content);
      previewContainer.appendChild(box);

      // Add "Add instruction" button after each item
      const addInstructionAfterBtn = document.createElement('button');
      addInstructionAfterBtn.className = 'add-instruction-btn';
      addInstructionAfterBtn.textContent = '+ Add instruction';
      addInstructionAfterBtn.addEventListener('click', () => {
        openInstructionModal(item.id);
      });
      previewContainer.appendChild(addInstructionAfterBtn);
    }
  });

  updateTokenCount();
}

function renderRawPreview() {
  const rawText = getRawText();
  const rawBlock = document.createElement('pre');
  rawBlock.className = 'raw-preview';
  rawBlock.textContent = rawText || 'Add files or code selections to build your prompt';
  previewContainer.appendChild(rawBlock);
}

function getRawText() {
  return items.map(item => {
    if (item.type === 'instruction') {
      return item.content;
    }
    if (showSnippetInfo) {
      return `--- ${item.name} ---\n${item.content}`;
    }
    return item.content;
  }).join('\n\n');
}

function updateTokenCount() {
  const fullText = items.map(item => item.content).join('\n');
  const words = fullText.trim().split(/\s+/).filter(Boolean).length;
  // rough token estimate: words * 1.3
  const tokens = Math.round(words * 1.3);
  tokenCountEl.textContent = `${tokens} tokens (${items.length} items)`;
}
