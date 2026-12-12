// backend/src/modules/menu/menu.controller.js
import crypto from 'crypto';
import { Op } from 'sequelize';
import Category from './Category.model.js';
import Product from './Product.model.js';
import Variant from './Variant.model.js';
import sequelize from '../../config/database.js';
import GlobalOption from './GlobalOption.model.js';
import { getIO } from '../../config/socket.js'; // 🔥 IMPORTAMOS LOS WEBSOCKETS

// 🔥 1. IMPORTAMOS SUPABASE PARA EL STORAGE
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

// ==========================================
// 🛠️ HELPER: INTERCEPTOR DE IMAGEN INDIVIDUAL A BUCKET
// ==========================================
const uploadSingleImageToStorage = async (imgStr, productId) => {
  if (!imgStr || typeof imgStr !== 'string') return imgStr;
  if (imgStr.startsWith('http')) return imgStr;

  if (imgStr.startsWith('data:image')) {
    try {
      const partes = imgStr.split(',');
      if (partes.length !== 2) return imgStr;

      const mimeType = partes[0].split(';')[0].split(':')[1] || 'image/jpeg';
      const base64Data = partes[1];
      
      const buffer = Buffer.from(base64Data, 'base64');
      const extension = mimeType.split('/')[1] || 'jpg';
      const fileName = `PROD-${productId}_${Date.now()}.${extension}`;

      const { error } = await supabase.storage
        .from('productos')
        .upload(fileName, buffer, {
          contentType: mimeType,
          upsert: true
        });

      if (error) {
        console.error(`Error subiendo imagen del producto al Bucket:`, error.message);
        return imgStr;
      }

      const { data: publicUrlData } = supabase.storage
        .from('productos')
        .getPublicUrl(fileName);

      if (publicUrlData && publicUrlData.publicUrl) {
        return publicUrlData.publicUrl;
      }
    } catch (err) {
      console.error("Error decodificando imagen Base64 del menú:", err);
    }
  }

  return imgStr;
};

// ==========================================
// 🏷️ HELPERS DE NORMALIZACIÓN Y UNICIDAD DE SKUs (BASE + PERSONALIZADOS)
// ==========================================
const normalizeSku = (rawSku) => {
  if (rawSku === undefined) return undefined;
  if (rawSku === null) return null;
  const cleaned = String(rawSku).trim().toUpperCase();
  return cleaned.length > 0 ? cleaned : null;
};

const parseCustomSkus = (raw) => {
  let list = raw;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch { list = []; }
  }
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch { list = []; }
  }
  return Array.isArray(list) ? list : [];
};

const sanitizeCustomSkus = (rawList) => {
  if (rawList === undefined) return { list: undefined, error: null };
  if (rawList === null) return { list: [], error: null };
  if (!Array.isArray(rawList)) {
    return { list: null, error: 'El formato de customSkus debe ser una lista.' };
  }

  const seenSkus = new Set();
  const cleanList = [];

  for (const item of rawList) {
    const sku = normalizeSku(item?.sku);
    if (!sku) {
      return { list: null, error: 'Todos los SKUs personalizados deben tener un código válido.' };
    }
    if (sku.length > 64) {
      return { list: null, error: `El SKU "${sku}" excede el máximo de 64 caracteres.` };
    }
    if (seenSkus.has(sku)) {
      return { list: null, error: `El SKU personalizado "${sku}" está repetido en este mismo producto.` };
    }
    seenSkus.add(sku);

    const extrasClean = Array.isArray(item?.extras)
      ? [...new Set(item.extras.map((e) => String(e || '').trim()).filter(Boolean))]
      : [];

    cleanList.push({
      id: item?.id ? String(item.id).trim() : crypto.randomUUID(),
      sku,
      tamano: item?.tamano ? String(item.tamano).trim() : null,
      leche: item?.leche ? String(item.leche).trim() : null,
      extras: extrasClean,
    });
  }

  return { list: cleanList, error: null };
};

const findSkuConflictInCatalog = async (
  skusToCheck = [],
  { excludeProductId = null, excludeOwnBase = false, excludeOwnCustom = false } = {}
) => {
  const targetSet = new Set(skusToCheck.map(normalizeSku).filter(Boolean));
  if (targetSet.size === 0) return null;

  const activeProducts = await Product.findAll({
    where: { isActive: true },
    attributes: ['id', 'name', 'sku', 'customSkus']
  });

  for (const prod of activeProducts) {
    const isSameProduct = excludeProductId && String(prod.id) === String(excludeProductId);

    if (!(isSameProduct && excludeOwnBase)) {
      const baseSku = normalizeSku(prod.sku);
      if (baseSku && targetSet.has(baseSku)) {
        return { sku: baseSku, productName: prod.name, isCustom: false };
      }
    }

    if (!(isSameProduct && excludeOwnCustom)) {
      const customList = parseCustomSkus(prod.customSkus);
      for (const entry of customList) {
        const entrySku = normalizeSku(entry?.sku);
        if (entrySku && targetSet.has(entrySku)) {
          return { sku: entrySku, productName: prod.name, isCustom: true };
        }
      }
    }
  }

  return null;
};

// ==========================================
// 📁 GESTIÓN DE CATEGORÍAS (Drag & Drop)
// ==========================================

export const getCategories = async (req, res) => {
  try {
    const categories = await Category.findAll({
      order: [['order', 'ASC']], 
      include: [{
        model: Product,
        as: 'products',
        attributes: ['id'] 
      }]
    });
    res.json(categories);
  } catch (error) {
    console.error('Error al obtener categorías:', error);
    res.status(500).json({ message: 'Error interno del servidor', error: error.message });
  }
};

export const createCategory = async (req, res) => {
  try {
    const { name } = req.body;
    const maxOrder = await Category.max('order') || 0;
    const newCategory = await Category.create({ 
      name, 
      order: maxOrder + 1 
    });
    res.status(201).json(newCategory);
  } catch (error) {
    console.error('Error al crear categoría:', error);
    res.status(500).json({ message: 'Error al crear la categoría', error: error.message });
  }
};

export const updateCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;
    
    const category = await Category.findByPk(id);
    if (!category) return res.status(404).json({ message: 'Categoría no encontrada' });

    await category.update({ name });
    res.json({ message: 'Categoría actualizada', category });
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar', error: error.message });
  }
};

export const reorderCategories = async (req, res) => {
  const { items } = req.body; 
  const transaction = await sequelize.transaction();

  try {
    const updatePromises = items.map(item => 
      Category.update(
        { order: item.order },
        { where: { id: item.id }, transaction }
      )
    );

    await Promise.all(updatePromises);
    await transaction.commit();

    res.json({ message: 'Orden de categorías actualizado correctamente' });
  } catch (error) {
    await transaction.rollback();
    console.error('Error en el reordenamiento:', error);
    res.status(500).json({ message: 'Error crítico al guardar el nuevo orden', error: error.message });
  }
};

export const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const productsCount = await Product.count({ where: { categoryId: id } });
    if (productsCount > 0) {
      return res.status(400).json({ 
        message: 'No puedes eliminar una categoría que contiene productos. Mueve los productos primero.' 
      });
    }

    await Category.destroy({ where: { id } });
    res.json({ message: 'Categoría eliminada' });
  } catch (error) {
    console.error('Error al eliminar categoría:', error);
    res.status(500).json({ message: 'Error al eliminar la categoría', error: error.message });
  }
};

// ==========================================
// 🍔 GESTIÓN DE PRODUCTOS
// ==========================================

export const getProducts = async (req, res) => {
  try {
    const products = await Product.findAll({
      include: [{ model: Variant, as: 'variants' }]
    });
    res.json(products);
  } catch (error) {
    console.error('Error al obtener productos:', error);
    res.status(500).json({ message: 'Error al obtener el menú', error: error.message });
  }
};

export const createProduct = async (req, res) => {
  try {
    const { 
      name, description, basePrice, imageUrl, controlarStock, stockQuantity, 
      categoryId, opciones, departamento, requiereCocina, isActive, 
      isAgotado, sku, customSkus
    } = req.body;

    const finalSku = sku !== undefined ? normalizeSku(sku) : null;
    const { list: cleanCustomSkus, error: customErr } = sanitizeCustomSkus(customSkus);
    if (customErr) {
      return res.status(400).json({ message: customErr });
    }
    const finalCustomSkus = cleanCustomSkus ?? [];

    if (finalSku && finalCustomSkus.some((c) => c.sku === finalSku)) {
      return res.status(400).json({
        message: `El SKU base "${finalSku}" no puede repetirse en los SKUs personalizados.`
      });
    }

    const allToCheck = [finalSku, ...finalCustomSkus.map((c) => c.sku)].filter(Boolean);
    if (allToCheck.length > 0) {
      const conflict = await findSkuConflictInCatalog(allToCheck);
      if (conflict) {
        return res.status(400).json({
          message: `El SKU "${conflict.sku}" ya está asignado a "${conflict.productName}".`
        });
      }
    }
    
    const finalImageUrl = await uploadSingleImageToStorage(imageUrl, `NEW_${Date.now()}`);

    const newProduct = await Product.create({
      name, description, basePrice, imageUrl: finalImageUrl, controlarStock, stockQuantity, categoryId, opciones, departamento, requiereCocina,
      sku: finalSku,
      customSkus: finalCustomSkus,
      isActive: isActive !== undefined ? isActive : true,
      isAgotado: isAgotado || false
    });

    getIO().emit('stock:update', [{
      id: newProduct.id,
      stock: newProduct.stockQuantity,
      isAgotado: newProduct.isAgotado
    }]);
    getIO().emit('pos:update');

    res.status(201).json({ message: 'Producto creado', product: newProduct });
  } catch (error) {
    res.status(500).json({ message: 'Error al crear producto', error: error.message });
  }
};

export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { 
      name, description, basePrice, imageUrl, controlarStock, stockQuantity, 
      categoryId, opciones, departamento, requiereCocina, isActive, disponible,
      isAgotado, sku, customSkus
    } = req.body;

    const product = await Product.findByPk(id);
    if (!product) return res.status(404).json({ message: 'Producto no encontrado' });

    const skuFinal = sku !== undefined ? normalizeSku(sku) : product.sku;

    let customSkusFinal = parseCustomSkus(product.customSkus);
    if (customSkus !== undefined) {
      const { list: cleanCustomSkus, error: customErr } = sanitizeCustomSkus(customSkus);
      if (customErr) {
        return res.status(400).json({ message: customErr });
      }
      customSkusFinal = cleanCustomSkus;
    }

    if (skuFinal && customSkusFinal.some((c) => normalizeSku(c.sku) === skuFinal)) {
      return res.status(400).json({
        message: `El SKU "${skuFinal}" ya está usado como SKU personalizado en este mismo producto.`
      });
    }

    const skusToValidate = [];
    if (sku !== undefined && skuFinal) skusToValidate.push(skuFinal);
    if (customSkus !== undefined) skusToValidate.push(...customSkusFinal.map((c) => c.sku));

    if (skusToValidate.length > 0) {
      const conflict = await findSkuConflictInCatalog(skusToValidate, {
        excludeProductId: id,
        excludeOwnBase: true,
        excludeOwnCustom: true
      });
      if (conflict) {
        return res.status(400).json({
          message: `El SKU "${conflict.sku}" ya está asignado a "${conflict.productName}".`
        });
      }
    }

    const finalImageUrl = await uploadSingleImageToStorage(imageUrl, id);

    const estadoFinal = isActive !== undefined ? isActive : (disponible !== undefined ? disponible : product.isActive);
    const agotadoFinal = isAgotado !== undefined ? isAgotado : product.isAgotado;

    await product.update({
      name, description, basePrice, imageUrl: finalImageUrl, controlarStock, stockQuantity, categoryId, opciones, departamento, requiereCocina,
      sku: skuFinal,
      customSkus: customSkusFinal,
      isActive: estadoFinal,
      isAgotado: agotadoFinal 
    });
    
    getIO().emit('stock:update', [{
      id: product.id,
      stock: product.stockQuantity,
      isAgotado: product.isAgotado
    }]);
    getIO().emit('pos:update');

    res.json({ message: 'Producto actualizado', product });
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar producto', error: error.message });
  }
};

export const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findByPk(id);
    if (!product) return res.status(404).json({ message: 'Producto no encontrado' });

    await product.update({ isActive: false });
    
    getIO().emit('stock:update', [{
      id: product.id,
      stock: 0,
      isAgotado: true
    }]);
    getIO().emit('pos:update');

    res.json({ message: 'Producto eliminado (desactivado)' });
  } catch (error) {
    res.status(500).json({ message: 'Error al eliminar producto', error: error.message });
  }
};

// ==========================================
// 🏷️ GESTIÓN RÁPIDA DE SKUs (BASE Y PERSONALIZADOS)
// ==========================================

export const getProductBySku = async (req, res) => {
  try {
    const sku = normalizeSku(req.params.sku);
    if (!sku) return res.status(400).json({ message: 'SKU inválido' });

    // 1. Buscar coincidencia en SKU base
    const product = await Product.findOne({
      where: {
        isActive: true,
        [Op.and]: [
          sequelize.where(
            sequelize.fn('UPPER', sequelize.fn('TRIM', sequelize.col('sku'))),
            sku
          )
        ]
      },
      include: [{ model: Variant, as: 'variants' }]
    });

    if (product) {
      return res.json(product);
    }

    // 2. Buscar coincidencia en SKUs personalizados de productos activos
    const activeProducts = await Product.findAll({
      where: { isActive: true },
      include: [{ model: Variant, as: 'variants' }]
    });

    for (const prod of activeProducts) {
      const customList = parseCustomSkus(prod.customSkus);
      const matched = customList.find((entry) => normalizeSku(entry?.sku) === sku);
      if (matched) {
        return res.json({
          ...prod.toJSON(),
          matchedCustomSku: matched
        });
      }
    }

    return res.status(404).json({ message: `No existe ningún producto activo con el SKU "${sku}".` });
  } catch (error) {
    res.status(500).json({ message: 'Error al buscar producto por SKU', error: error.message });
  }
};

export const updateProductSku = async (req, res) => {
  try {
    const { id } = req.params;
    const skuFinal = normalizeSku(req.body.sku);

    const product = await Product.findByPk(id);
    if (!product) return res.status(404).json({ message: 'Producto no encontrado' });

    if (skuFinal) {
      const conflict = await findSkuConflictInCatalog([skuFinal], {
        excludeProductId: id,
        excludeOwnBase: true,
        excludeOwnCustom: false
      });
      if (conflict) {
        return res.status(400).json({
          message: `El SKU "${conflict.sku}" ya está asignado a "${conflict.productName}".`
        });
      }
    }

    await product.update({ sku: skuFinal ?? null });
    getIO().emit('pos:update');

    res.json({
      message: skuFinal ? 'SKU actualizado' : 'SKU removido',
      product: {
        id: product.id,
        name: product.name,
        sku: product.sku,
        customSkus: parseCustomSkus(product.customSkus)
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar SKU', error: error.message });
  }
};

export const updateProductCustomSkus = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findByPk(id);
    if (!product) return res.status(404).json({ message: 'Producto no encontrado' });

    const { list: cleanCustomSkus, error: customErr } = sanitizeCustomSkus(req.body.customSkus);
    if (customErr) {
      return res.status(400).json({ message: customErr });
    }

    const finalList = cleanCustomSkus ?? [];
    if (finalList.length > 0) {
      const conflict = await findSkuConflictInCatalog(
        finalList.map((c) => c.sku),
        {
          excludeProductId: id,
          excludeOwnBase: false,
          excludeOwnCustom: true
        }
      );
      if (conflict) {
        return res.status(400).json({
          message: `El SKU "${conflict.sku}" ya está asignado a "${conflict.productName}".`
        });
      }
    }

    product.set('customSkus', finalList);
    product.changed('customSkus', true);
    await product.save();

    getIO().emit('pos:update');

    res.json({
      message: 'SKUs personalizados guardados correctamente',
      product: {
        id: product.id,
        name: product.name,
        sku: product.sku,
        customSkus: finalList
      }
    });
  } catch (error) {
    console.error('Error al actualizar SKUs personalizados:', error);
    res.status(500).json({ message: 'Error al guardar SKUs personalizados', error: error.message });
  }
};

export const bulkGenerateSkus = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { productIds, prefix = 'LYA' } = req.body || {};
    const cleanPrefix = String(prefix).trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'LYA';

    // Recolectamos todos los SKUs usados (base y personalizados) para nunca repetir
    const allProducts = await Product.findAll({
      attributes: ['sku', 'customSkus'],
      transaction
    });

    const usedSkus = new Set();
    const regex = new RegExp(`^${cleanPrefix}-(\\d+)$`, 'i');
    let maxNum = 0;

    const registerUsed = (raw) => {
      const norm = normalizeSku(raw);
      if (!norm) return;
      usedSkus.add(norm);
      const match = norm.match(regex);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    };

    for (const row of allProducts) {
      registerUsed(row.sku);
      for (const entry of parseCustomSkus(row.customSkus)) {
        registerUsed(entry?.sku);
      }
    }

    const whereTarget = {
      isActive: true,
      [Op.or]: [
        { sku: null },
        { sku: '' },
        sequelize.where(sequelize.fn('TRIM', sequelize.col('sku')), '')
      ]
    };
    if (Array.isArray(productIds) && productIds.length > 0) {
      whereTarget.id = { [Op.in]: productIds };
    }

    const targets = await Product.findAll({
      where: whereTarget,
      order: [['createdAt', 'ASC']],
      transaction
    });

    const updated = [];
    for (const prod of targets) {
      let newSku = '';
      do {
        maxNum += 1;
        newSku = `${cleanPrefix}-${String(maxNum).padStart(4, '0')}`;
      } while (usedSkus.has(newSku));

      usedSkus.add(newSku);
      await prod.update({ sku: newSku }, { transaction });
      updated.push({ id: prod.id, name: prod.name, sku: newSku });
    }

    await transaction.commit();
    if (updated.length > 0) {
      getIO().emit('pos:update');
    }

    res.json({
      message: updated.length > 0
        ? `Se generaron ${updated.length} SKUs correctamente.`
        : 'Todos los productos seleccionados ya tenían SKU.',
      count: updated.length,
      updated
    });
  } catch (error) {
    await transaction.rollback();
    console.error('Error generando SKUs masivos:', error);
    res.status(500).json({ message: 'Error al generar SKUs', error: error.message });
  }
};

// ==========================================
// ⚙️ GESTIÓN DE OPCIONES GLOBALES
// ==========================================
export const getGlobalOptions = async (req, res) => {
  try {
    const options = await GlobalOption.findAll({
      order: [['order', 'ASC']]
    });
    res.json(options);
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener opciones', error: error.message });
  }
};

export const createGlobalOption = async (req, res) => {
  try {
    const { tipo } = req.body;
    const maxOrder = await GlobalOption.max('order', { where: { tipo } }) || 0;
    
    const newOption = await GlobalOption.create({
      ...req.body,
      order: maxOrder + 1
    });
    res.status(201).json(newOption);
  } catch (error) {
    res.status(500).json({ message: 'Error al crear opción', error: error.message });
  }
};

export const reorderGlobalOptions = async (req, res) => {
  const { items } = req.body;
  const transaction = await sequelize.transaction();

  try {
    const updatePromises = items.map(item => 
      GlobalOption.update(
        { order: item.order },
        { where: { id: item.id }, transaction }
      )
    );

    await Promise.all(updatePromises);
    await transaction.commit();

    res.json({ message: 'Orden de opciones actualizado correctamente' });
  } catch (error) {
    await transaction.rollback();
    console.error('Error en el reordenamiento de opciones:', error);
    res.status(500).json({ message: 'Error al guardar el nuevo orden', error: error.message });
  }
};

export const deleteGlobalOption = async (req, res) => {
  try {
    await GlobalOption.destroy({ where: { id: req.params.id } });
    res.json({ message: 'Opción eliminada' });
  } catch (error) {
    res.status(500).json({ message: 'Error al eliminar', error: error.message });
  }
};