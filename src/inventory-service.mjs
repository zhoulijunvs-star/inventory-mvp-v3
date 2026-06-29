import { pool } from './db.mjs';
import { includesIgnoreCase, normalizeText, toNumber } from './utils.mjs';

export class ValidationError extends Error {}
export class NotFoundError extends Error {}
export class InsufficientStockError extends Error {}

function requireText(value, field) {
  const text = normalizeText(value);
  if (!text) throw new ValidationError(`${field}不能为空`);
  return text;
}

function requireNonNegativeNumber(value, field) {
  const num = toNumber(value);
  if (!Number.isFinite(num) || num < 0) throw new ValidationError(`${field}必须是大于等于0的数字`);
  return num;
}

function requirePositiveNumber(value, field) {
  const num = toNumber(value);
  if (!Number.isFinite(num) || num <= 0) throw new
ValidationError(`${field}必须是大于0的数字`);
  return num;
}

function decorateMaterial(row) {
  let stockStatus = 'ok';
  if (Number(row.current_stock) <= 0) stockStatus = 'out';
  else if (Number(row.current_stock) <= Number(row.min_stock)) stockStatus = 'low';
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    sku: row.sku,
    unit: row.unit,
    minStock: Number(row.min_stock),
    stock: Number(row.current_stock),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    stockStatus
  };
}

export function createInventoryService() {
  return {
    async createMaterial(input) {
      const name = requireText(input.name, '物料名称');
      const category = requireText(input.category, '分类');
      const sku = requireText(input.sku, 'SKU');
      const unit = requireText(input.unit, '单位');
      const minStock = requireNonNegativeNumber(input.minStock, '低库存阈值');

      const [result] = await pool.query(
        'INSERT INTO materials (name, category, sku, unit, min_stock, current_stock) VALUES (?, ?, ?, ?, ?, 0)',
        [name, category, sku, unit, minStock]
      );
      return this.getMaterial(result.insertId);
    },

    async listMaterials(filters = {}) {
      const [rows] = await pool.query('SELECT * FROM materials ORDER BY id DESC');
      const keyword = normalizeText(filters.keyword).toLowerCase();
      const category = normalizeText(filters.category).toLowerCase();
      return rows
        .filter((item) => {
          const matchesKeyword = !keyword || [item.name, item.sku, item.category].some((v) => String(v).toLowerCase().includes(keyword));
          const matchesCategory = !category || String(item.category).toLowerCase() === category;
          return matchesKeyword && matchesCategory;
        })
        .map(decorateMaterial);
    },

    async getMaterial(id) {
      const [rows] = await pool.query('SELECT * FROM materials WHERE id = ?', [id]);
      if (!rows.length) throw new NotFoundError('物料不存在');
      return decorateMaterial(rows[0]);
    },

    async updateMaterial(id, updates) {
      const current = await this.getMaterial(id);
      const name = updates.name !== undefined ? requireText(updates.name, '物料名称') : current.name;
      const category = updates.category !== undefined ? requireText(updates.category, '分类') : current.category;
      const sku = updates.sku !== undefined ? requireText(updates.sku, 'SKU') : current.sku;
      const unit = updates.unit !== undefined ? requireText(updates.unit, '单位') : current.unit;
      const minStock = updates.minStock !== undefined ? requireNonNegativeNumber(updates.minStock, '低库存阈值') : current.minStock;

      await pool.query(
        'UPDATE materials SET name = ?, category = ?, sku = ?, unit = ?, min_stock = ? WHERE id = ?',
        [name, category, sku, unit, minStock, id]
      );
      return this.getMaterial(id);
    },

    async deleteMaterial(id) {
      const [result] = await pool.query('DELETE FROM materials WHERE id = ?', [id]);
      if (result.affectedRows === 0) throw new NotFoundError('物料不存在');
      return { ok: true };
    },

    async recordStockIn(input) {
      const materialId = requireText(input.materialId, '物料ID');
      const quantity = requirePositiveNumber(input.quantity, '入库数量');
      const note = normalizeText(input.note);
      const material = await this.getMaterial(materialId);

      await pool.query('UPDATE materials SET current_stock = current_stock + ? WHERE id = ?', [quantity, materialId]);
      const [result] = await pool.query(
        'INSERT INTO movements (type, material_id, quantity, project_name, note) VALUES (?, ?, ?, ?, ?)',
        ['stock_in', materialId, quantity, null, note || null]
      );
      return {
        id: result.insertId,
        type: 'stock_in',
        materialId: Number(materialId),
        materialName: material.name,
        quantity,
        projectName: '',
        note,
        createdAt: new Date().toISOString()
      };
    },

    async recordStockOut(input) {
      const materialId = requireText(input.materialId, '物料ID');
      const quantity = requirePositiveNumber(input.quantity, '出库数量');
      const projectName = requireText(input.projectName, '项目名称');
      const note = normalizeText(input.note);
      const material = await this.getMaterial(materialId);
      if (material.stock < quantity) throw new InsufficientStockError('库存不足');

      await pool.query('UPDATE materials SET current_stock = current_stock - ? WHERE id = ?', [quantity, materialId]);
      const [result] = await pool.query(
        'INSERT INTO movements (type, material_id, quantity, project_name, note) VALUES (?, ?, ?, ?, ?)',
        ['stock_out', materialId, quantity, projectName, note || null]
      );
      return {
        id: result.insertId,
        type: 'stock_out',
        materialId: Number(materialId),
        materialName: material.name,
        quantity,
        projectName,
        note,
        createdAt: new Date().toISOString()
      };
    },

    async listMovements(filters = {}) {
      const [rows] = await pool.query(
        `SELECT m.*, mat.name AS material_name
         FROM movements m
         JOIN materials mat ON mat.id = m.material_id
         ORDER BY m.id DESC`
      );
      const keyword = normalizeText(filters.keyword);
      const type = normalizeText(filters.type);
      const project = normalizeText(filters.project);
      const startDate = normalizeText(filters.startDate);
      const endDate = normalizeText(filters.endDate);

      return rows.filter((item) => {
        const matchesKeyword = !keyword || [item.material_name, item.note, item.project_name].some((v) => includesIgnoreCase(v, keyword));
        const matchesType = !type || item.type === type;
        const matchesProject = !project || includesIgnoreCase(item.project_name, project);
        const iso = new Date(item.created_at).toISOString();
        const matchesStart = !startDate || iso >= startDate;
        const matchesEnd = !endDate || iso <= endDate;
        return matchesKeyword && matchesType && matchesProject && matchesStart && matchesEnd;
      }).map((item) => ({
        id: item.id,
        type: item.type,
        materialId: item.material_id,
        materialName: item.material_name,
        quantity: Number(item.quantity),
        projectName: item.project_name || '',
        note: item.note || '',
        createdAt: new Date(item.created_at).toISOString()
      }));
    },

    async listLowStockMaterials() {
      const materials = await this.listMaterials({});
      return materials.filter((item) => item.stockStatus === 'low' || item.stockStatus === 'out');
    }
  };
}

