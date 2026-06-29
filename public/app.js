const state = {
  materials: [],
  movements: [],
  alerts: [],
  editingId: ''
};

const el = {
  materialForm: document.querySelector('#material-form'),
  materialFormTitle: document.querySelector('#material-form-title'),
  cancelEdit: document.querySelector('#cancel-edit'),
  filterForm: document.querySelector('#filter-form'),
  stockInForm: document.querySelector('#stock-in-form'),
  stockOutForm: document.querySelector('#stock-out-form'),
  movementFilterForm: document.querySelector('#movement-filter-form'),
  materials: document.querySelector('#materials'),
  movements: document.querySelector('#movements'),
  alerts: document.querySelector('#alerts'),
  message: document.querySelector('#message')
};

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(body?.error || '请求失败');
  return body;
}

function showMessage(text, isError = false) {
  el.message.textContent = text;
  el.message.className = `message ${isError ? 'error' : 'success'}`;
}

function resetMaterialForm() {
  state.editingId = '';
  el.materialForm.reset();
  el.materialForm.id.value = '';
  el.materialFormTitle.textContent = '新增物料';
  el.cancelEdit.classList.add('hidden');
}

function startEditMaterial(item) {
  state.editingId = item.id;
  el.materialForm.id.value = item.id;
  el.materialForm.name.value = item.name;
  el.materialForm.category.value = item.category;
  el.materialForm.sku.value = item.sku;
  el.materialForm.unit.value = item.unit;
  el.materialForm.minStock.value = item.minStock;
  el.materialFormTitle.textContent = `编辑物料：${item.name}`;
  el.cancelEdit.classList.remove('hidden');
  el.materialForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderMaterials() {
  const rows = state.materials.map((item) =>
`
    <tr>
      <td>${item.name}</td>
      <td>${item.category}</td>
      <td>${item.sku}</td>
      <td>${item.unit}</td>
      <td>${item.stock}</td>
      <td>${item.minStock}</td>
      <td><span class="badge ${item.stockStatus}">${item.stockStatus === 'out' ? '缺货' : item.stockStatus === 'low' ? '低库存' : '正常'}</span></td>
      <td>
        <div class="table-actions">
          <button data-edit="${item.id}" class="secondary">编辑</button>
          <button data-delete="${item.id}" class="danger">删除</button>
        </div>
      </td>
    </tr>`).join('');

  el.materials.innerHTML = `
    <table>
      <thead><tr><th>名称</th><th>分类</th><th>SKU</th><th>单位</th><th>库存</th><th>阈值</th><th>状态</th><th>操作</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="8">暂无数据</td></tr>'}</tbody>
    </table>`;

  for (const select of [el.stockInForm.materialId, el.stockOutForm.materialId]) {
    select.innerHTML = state.materials.map((item) => `<option value="${item.id}">${item.name}（库存 ${item.stock}${item.unit}）</option>`).join('');
  }

  el.materials.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!confirm('确定删除该物料吗？')) return;
      try {
        await api(`/api/materials/${button.dataset.delete}`, { method: 'DELETE' });
        if (state.editingId === String(button.dataset.delete)) resetMaterialForm();
        showMessage('物料已删除');
        await refresh();
      } catch (error) {
        showMessage(error.message, true);
      }
    });
  });

  el.materials.querySelectorAll('[data-edit]').forEach((button) => {
    button.addEventListener('click', () => {
      const item = state.materials.find((x) => String(x.id) === String(button.dataset.edit));
      if (item) startEditMaterial(item);
    });
  });
}

function renderMovements() {
  const rows = state.movements.map((item) => `
    <tr>
      <td>${item.type === 'stock_in' ? '入库' : '出库'}</td>
      <td>${item.materialName}</td>
      <td>${item.quantity}</td>
      <td>${item.projectName || '-'}</td>
      <td>${item.note || '-'}</td>
      <td>${new Date(item.createdAt).toLocaleString('zh-CN')}</td>
    </tr>`).join('');
  el.movements.innerHTML = `
    <table>
      <thead><tr><th>类型</th><th>物料</th><th>数量</th><th>项目</th><th>备注</th><th>时间</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6">暂无流水</td></tr>'}</tbody>
    </table>`;
}

function renderAlerts() {
  if (!state.alerts.length) {
    el.alerts.innerHTML = '<p>当前没有低库存或缺货物料。</p>';
    return;
  }
  el.alerts.innerHTML = state.alerts.map((item) => `
    <div class="alert-item ${item.stockStatus}">
      <strong>${item.name}</strong>：当前库存 ${item.stock}${item.unit}，阈值 ${item.minStock}${item.unit}，状态：${item.stockStatus === 'out' ? '缺货' : '低库存'}
    </div>`).join('');
}

async function refreshMaterials(filters = {}) {
  const params = new URLSearchParams(filters);
  state.materials = await api(`/api/materials?${params.toString()}`);
  renderMaterials();
}

async function refreshMovements(filters = {}) {
  const params = new URLSearchParams(filters);
  state.movements = await api(`/api/movements?${params.toString()}`);
  renderMovements();
}

async function refreshAlerts() {
  state.alerts = await api('/api/alerts/low-stock');
  renderAlerts();
}

async function refresh() {
  await Promise.all([refreshMaterials(), refreshMovements(), refreshAlerts()]);
}

el.materialForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(el.materialForm).entries());
  try {
    if (state.editingId) {
      await api(`/api/materials/${state.editingId}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          sku: form.sku,
          unit: form.unit,
          minStock: form.minStock
        })
      });
      showMessage('物料已更新');
    } else {
      await api('/api/materials', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          sku: form.sku,
          unit: form.unit,
          minStock: form.minStock
        })
      });
      showMessage('物料已新增');
    }
    resetMaterialForm();
    await refresh();
  } catch (error) {
    showMessage(error.message, true);
  }
});

el.cancelEdit.addEventListener('click', () => {
  resetMaterialForm();
  showMessage('已取消编辑');
});

el.filterForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const filters = Object.fromEntries(new FormData(el.filterForm).entries());
  try {
    await refreshMaterials(filters);
    showMessage('物料筛选完成');
  } catch (error) {
    showMessage(error.message, true);
  }
});

el.stockInForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(el.stockInForm).entries());
  try {
    await api('/api/stock-in', { method: 'POST', body: JSON.stringify(form) });
    el.stockInForm.reset();
    showMessage('入库登记成功');
    await refresh();
  } catch (error) {
    showMessage(error.message, true);
  }
});

el.stockOutForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(el.stockOutForm).entries());
  try {
    await api('/api/stock-out', { method: 'POST', body: JSON.stringify(form) });
    el.stockOutForm.reset();
    showMessage('出库登记成功');
    await refresh();
  } catch (error) {
    showMessage(error.message, true);
  }
});

el.movementFilterForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const filters = Object.fromEntries(new FormData(el.movementFilterForm).entries());
  try {
    await refreshMovements(filters);
    showMessage('流水筛选完成');
  } catch (error) {
    showMessage(error.message, true);
  }
});

resetMaterialForm();
refresh().catch((error) => showMessage(error.message, true));

