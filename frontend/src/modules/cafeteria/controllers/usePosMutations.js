// frontend/src/modules/cafeteria/controllers/usePosMutations.js
import { useState, useRef } from 'react';
import client from '../../../api/client.js';

const parseAccountName = (str) => {
  if (!str) return 'General';
  const s = String(str);
  if (s.includes(' | ')) return s.split(' | ')[0].trim();
  if (s.includes(' - ')) {
    const parts = s.split(' - ');
    const possiblePhone = parts[parts.length - 1].replace(/\D/g, '');
    if (possiblePhone.length >= 10) return parts.slice(0, -1).join(' - ').trim();
  }
  return s;
};

export const usePosMutations = ({
  cart, setCart,
  activeOrderId, setActiveOrderId,
  mesaActual,
  setCuentasTelefonos,
  setPaidAccounts,
  setOrderStatus,
  cuentasPagadasReales,
  triggerNotification,
  checkAndExecuteMove,
  checkAndExecuteMerge
}) => {
  const [kitchenSendState, setKitchenSendState] = useState(null); // null | 'sending' | 'success'
  const [isProcessing, setIsProcessing] = useState(false); 
  
  const lockRef = useRef(false);
  const isSuccess = kitchenSendState === 'success';

  const getAccountTicketDiscount = (cuentaTarget) => {
    const discountItem = cart.find(
      i => i.isVirtualDiscount && i.status !== 'CANCELLED' && (i.cuenta || 'General') === (cuentaTarget || 'General')
    );
    if (!discountItem) return null;
    return {
      cuenta: cuentaTarget || 'General',
      promoId: discountItem.promoId,
      name: discountItem.nombre || 'Descuento Promoción',
      amount: Math.abs(Number(discountItem.precio) * (discountItem.qty || 1))
    };
  };

  // 🔥 Obtiene la suma y el desglose de descuentos por ticket de todas las cuentas pendientes al cobrar toda la mesa
  const getFullOrderTicketDiscounts = () => {
    const unpaidDiscountItems = cart.filter(
      i => i.isVirtualDiscount && i.status !== 'CANCELLED' && !cuentasPagadasReales.includes(i.cuenta || 'General')
    );
    if (unpaidDiscountItems.length === 0) return { ticketDiscount: null, ticketDiscountsByAccount: [] };

    const ticketDiscountsByAccount = unpaidDiscountItems.map(d => ({
      cuenta: d.cuenta || 'General',
      promoId: d.promoId,
      name: d.nombre || 'Descuento Promoción',
      amount: Math.abs(Number(d.precio) * (d.qty || 1))
    }));

    const totalDiscountAmount = ticketDiscountsByAccount.reduce((sum, d) => sum + d.amount, 0);
    return {
      ticketDiscount: {
        promoId: ticketDiscountsByAccount[0].promoId,
        name: ticketDiscountsByAccount.map(d => d.name).join(' + '),
        amount: totalDiscountAmount
      },
      ticketDiscountsByAccount
    };
  };

  const mapDBItemToLocal = (dbItem, itemsNuevos = []) => {
      let parsedPreps = [];
      let savedTicketDiscount = null;

      if (dbItem.notes) { 
        try { parsedPreps = JSON.parse(dbItem.notes); } 
        catch(e) { parsedPreps = [{ detalles: "Personalización" }]; } 
      }
      if (!Array.isArray(parsedPreps)) parsedPreps = [parsedPreps || {}];
      
      let isTransferredVal = dbItem.isTransferred || false;
      try {
        const promoMeta = parsedPreps.find(n => n && n._isPromoMeta);
        if (promoMeta && promoMeta.isTransferred) isTransferredVal = true;
        savedTicketDiscount = parsedPreps.find(n => n && n._isTicketDiscountMeta) || null;
      } catch(e) {}

      // Limpiamos metadatos internos para que no se pinten como notas de cocina
      const cleanPreps = parsedPreps.filter(
        n => n && !n._isPromoMeta && !n._isTicketDiscountMeta && !n._isReleased && !n._isPaid
      );
      
      return { 
        id: dbItem.productId, 
        nombre: dbItem.product?.name || dbItem.product?.nombre || 'Producto', 
        imagen: dbItem.product?.imageUrl || null, 
        precio: parseFloat(dbItem.subtotal) / (dbItem.quantity || 1), 
        qty: dbItem.quantity, 
        preparaciones: cleanPreps.length > 0 ? cleanPreps : [{}], 
        enviadoCocina: true, 
        kitchenStatus: dbItem.kitchenStatus, 
        status: dbItem.status || 'ACTIVE', 
        cuenta: dbItem.cuenta || 'General', 
        isTakeaway: dbItem.isTakeaway || false, 
        backendItemId: String(dbItem.id), 
        requiereCocina: dbItem.product?.requiereCocina !== undefined
          ? dbItem.product.requiereCocina !== false
          : itemsNuevos.find(n => String(n.id) === String(dbItem.productId))?.requiereCocina !== false,
        isAutoPromo: dbItem.isAutoPromo || false,
        promoLabel: dbItem.promoLabel || null,
        precioOriginal: dbItem.precioOriginal || null,
        isTransferred: isTransferredVal,
        savedTicketDiscount
      };
  };

  const simulateKitchenSend = async (preventUnlock = false, onComplete = null) => {
    if (typeof preventUnlock === 'function') {
        onComplete = preventUnlock;
        preventUnlock = false;
    }

    const itemsNuevos = cart.filter(p => !p.enviadoCocina && !p.isVirtualDiscount);
    if (itemsNuevos.length === 0) { 
      if (!preventUnlock && onComplete) onComplete(); 
      return activeOrderId; 
    }
    
    if (!preventUnlock) {
        if (lockRef.current) return activeOrderId;
        lockRef.current = true;
        setIsProcessing(true);
        setKitchenSendState('sending');
    }
    
    try {
      let orderId = activeOrderId;
      if (!orderId) {
        const isLlevarMode = mesaActual?.zona === 'llevar' || mesaActual?.zona === 'vitrina';
        const res = await client.post('/pos/orders', { 
          orderType: isLlevarMode ? 'LLEVAR' : 'SALON', 
          tableId: isLlevarMode ? null : mesaActual?.id, 
          ticketId: isLlevarMode ? (mesaActual?.numero || 'MOSTRADOR') : null 
        });
        
        orderId = res.data?.order?.id || res.data?.id || res.data?.newOrderId;
        if (orderId) setActiveOrderId(orderId);

        setCuentasTelefonos(prev => {
            if (Object.keys(prev).length > 0) {
                localStorage.setItem(`lya_phones_${orderId}`, JSON.stringify(prev));
            }
            return prev;
        });
      }

      const payload = itemsNuevos.map(item => ({ 
        productId: item.id, 
        quantity: item.qty, 
        subtotal: item.precio * item.qty, 
        cuenta: item.cuenta || 'General', 
        notes: JSON.stringify(item.preparaciones), 
        isTakeaway: item.isTakeaway || false,
        isAutoPromo: item.isAutoPromo || false,
        promoLabel: item.promoLabel || null,
        precioOriginal: item.precioOriginal || null
      }));

      const response = await client.post(`/pos/orders/${orderId}/items`, { items: payload });
      
      if (response.data.newOrderId && response.data.newOrderId !== orderId) {
          setActiveOrderId(response.data.newOrderId);
          orderId = response.data.newOrderId; 
      }

      let allItemsFromDB = response.data.orderItems || response.data.items || response.data.order?.items || response.data.order?.OrderItems || [];
      
      if (allItemsFromDB.length > 0) {
          const updatedNewItems = allItemsFromDB.map(dbItem => mapDBItemToLocal(dbItem, itemsNuevos));
          setCart(prev => {
              const unsentLocal = prev.filter(p => (!p.enviadoCocina && !itemsNuevos.includes(p)) || p.isVirtualDiscount);
              return [...updatedNewItems, ...unsentLocal];
          });
      } else {
          setCart(prev => prev.map(p => 
              itemsNuevos.includes(p) 
                  ? { ...p, enviadoCocina: true, kitchenStatus: 'PENDING' } 
                  : p
          ));
      }
      
      if (!preventUnlock) {
          setKitchenSendState('success');
          await new Promise(resolve => setTimeout(resolve, 1150));
          setKitchenSendState(null);
          if (onComplete) onComplete();
      }

      return orderId;

    } catch (error) { 
        if (!preventUnlock) setKitchenSendState(null); 
        console.error("Error al enviar a cocina:", error);
        throw error;
    } finally {
        if (!preventUnlock) {
            lockRef.current = false;
            setIsProcessing(false);
        }
    }
  };

  const handleCheckout = async (paymentDetails, onComplete) => {
    if (lockRef.current) return;
    lockRef.current = true;
    setIsProcessing(true);

    try {
      let targetOrderId = activeOrderId;

      if (cart.some(p => !p.enviadoCocina && !p.isVirtualDiscount)) {
        targetOrderId = await simulateKitchenSend(true);
      }
      
      const method = paymentDetails?.method || 'efectivo';
      const { ticketDiscount, ticketDiscountsByAccount } = getFullOrderTicketDiscounts();
      
      if (targetOrderId) {
        await client.put(`/pos/orders/${targetOrderId}/pay`, { 
          isFullPayment: true, 
          paymentMethod: method,
          ticketDiscount,
          ticketDiscountsByAccount
        });
      }
      
      setOrderStatus('PAID');
      
      setPaidAccounts(prev => {
        const todasLasCuentas = Array.from(new Set(cart.map(i => i.cuenta || 'General')));
        const newArr = Array.from(new Set([...prev, ...todasLasCuentas]));
        if (targetOrderId) localStorage.setItem(`lya_paid_${targetOrderId}`, JSON.stringify(newArr));
        return newArr;
      });

      if (onComplete) onComplete();

    } catch (error) { 
      if (triggerNotification) triggerNotification(error?.response?.data?.message || "Error al procesar el pago en caja", "error");
      throw error; 
    } finally {
      lockRef.current = false;
      setIsProcessing(false);
    }
  };

  // 🔥 EJECUTOR INTERNO DE MOVIMIENTO DE PRODUCTO INDIVIDUAL
  const executeMoveItemToCuenta = async (item, target, qtyToMove, ruptureData = {}) => {
    if (lockRef.current) return;
    lockRef.current = true;
    setIsProcessing(true);
    const itemsToProcess = item._groupedItems || [item];
    const { revokeMovedItemPromo = false, revokePromos = [] } = ruptureData;
    
    try {
        let remainingToMove = qtyToMove;
        let allItemsFromDB = null;
        let dbMoveMade = false;
        
        for (const subItem of itemsToProcess) {
            if (remainingToMove <= 0) break;
            const qtyFromThis = Math.min(subItem.qty, remainingToMove);
            
            if (subItem.enviadoCocina) {
                const response = await client.put(`/pos/orders/items/${subItem.backendItemId}/move`, { 
                  targetCuenta: target, 
                  qtyToMove: qtyFromThis,
                  revokeMovedItemPromo,
                  revokePromos
                });
                allItemsFromDB = response.data.orderItems || [];
                dbMoveMade = true;
            } else {
                setCart(prev => {
                   const newCart = [...prev];
                   const prepStr = JSON.stringify(subItem.preparaciones[0] || {});
                   let idx = newCart.indexOf(subItem);
                   
                   if (idx === -1) { 
                     idx = newCart.findIndex(p => 
                       p.id === subItem.id && p.precio === subItem.precio && 
                       (p.cuenta || 'General') === (subItem.cuenta || 'General') && !!p.isTakeaway === !!subItem.isTakeaway && 
                       !p.enviadoCocina && JSON.stringify(p.preparaciones[0] || {}) === prepStr
                     ); 
                   }
                   
                   if(idx !== -1) {
                       const movedUnitPrice = revokeMovedItemPromo 
                         ? Number(subItem.precioOriginal || subItem.precioBase || subItem.precio) 
                         : subItem.precio;

                       const existingIdx = newCart.findIndex(p => 
                         p.id === subItem.id && Number(p.precio).toFixed(2) === Number(movedUnitPrice).toFixed(2) && 
                         (p.cuenta || 'General') === target && !!p.isTakeaway === !!subItem.isTakeaway && 
                         !p.enviadoCocina && !p.isAutoPromo && JSON.stringify(p.preparaciones[0] || {}) === prepStr
                       );
                       
                       if (existingIdx !== -1) {
                           newCart[existingIdx] = { 
                             ...newCart[existingIdx], 
                             qty: newCart[existingIdx].qty + qtyFromThis, 
                             preparaciones: [...newCart[existingIdx].preparaciones, ...subItem.preparaciones.slice(0, qtyFromThis)],
                             isTransferred: true
                           };
                           
                           if (qtyFromThis < newCart[idx].qty) { 
                             newCart[idx] = { ...newCart[idx], qty: newCart[idx].qty - qtyFromThis, preparaciones: newCart[idx].preparaciones.slice(qtyFromThis) }; 
                           } else { 
                             newCart.splice(idx, 1); 
                           }
                       } else {
                           const movedProps = {
                             ...subItem,
                             cuenta: target,
                             precio: movedUnitPrice,
                             isAutoPromo: revokeMovedItemPromo ? false : subItem.isAutoPromo,
                             promoLabel: revokeMovedItemPromo ? null : subItem.promoLabel,
                             promoId: revokeMovedItemPromo ? null : subItem.promoId,
                             promoType: revokeMovedItemPromo ? null : subItem.promoType,
                             isTransferred: true
                           };

                           if (qtyFromThis < newCart[idx].qty) { 
                             newCart[idx] = { ...newCart[idx], qty: newCart[idx].qty - qtyFromThis, preparaciones: newCart[idx].preparaciones.slice(qtyFromThis) }; 
                             newCart.push({ ...movedProps, qty: qtyFromThis, preparaciones: subItem.preparaciones.slice(0, qtyFromThis) }); 
                           } else { 
                             newCart[idx] = movedProps; 
                           }
                       }
                   }
                   return newCart;
                });
            }
            remainingToMove -= qtyFromThis;
        }
        
        if (dbMoveMade && allItemsFromDB) {
            const updatedCart = allItemsFromDB.map(dbItem => mapDBItemToLocal(dbItem));
            setCart(prev => { 
              const unsentLocal = prev.filter(p => !p.enviadoCocina || p.isVirtualDiscount); 
              return [...updatedCart, ...unsentLocal]; 
            });
        }
    } catch (error) { 
      triggerNotification("Error al mover los ítems de cuenta.", "error");
      throw error;
    } finally {
      lockRef.current = false;
      setIsProcessing(false);
    }
  };

  // 🔥 FUNCIÓN PÚBLICA DE MOVIMIENTO INDIVIDUAL
  const moveItemToCuenta = (item, target, qtyToMove = item.qty) => { 
    if (cuentasPagadasReales.includes(target)) {
      triggerNotification(`La cuenta "${parseAccountName(target)}" ya está cobrada. No puedes moverle más productos.`, 'error');
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      if (typeof checkAndExecuteMove === 'function') {
        checkAndExecuteMove(
          item,
          target,
          qtyToMove,
          async (ruptureData) => {
            await executeMoveItemToCuenta(item, target, qtyToMove, ruptureData);
            resolve(true);
          },
          () => {
            resolve(false);
          }
        );
      } else {
        executeMoveItemToCuenta(item, target, qtyToMove).then(() => resolve(true));
      }
    });
  };

  // 🔥 EJECUTOR INTERNO DE UNIÓN DE CUENTAS
  const executeMergeAccountToCuenta = async (sourceCuenta, targetCuenta) => {
    if (lockRef.current) return false;
    lockRef.current = true;
    setIsProcessing(true);

    try {
      const itemsToMove = cart.filter(
        i => (i.cuenta || 'General') === sourceCuenta && i.status !== 'CANCELLED' && !i.isVirtualDiscount
      );

      let allItemsFromDB = null;
      let dbMoveMade = false;

      for (const item of itemsToMove.filter(i => i.enviadoCocina && i.backendItemId)) {
        const response = await client.put(`/pos/orders/items/${item.backendItemId}/move`, {
          targetCuenta: targetCuenta,
          qtyToMove: item.qty,
          revokeMovedItemPromo: Boolean(item.isAutoPromo)
        });
        allItemsFromDB = response.data.orderItems || [];
        dbMoveMade = true;
      }

      const normalizeUnsentMoved = (p) => {
        if ((p.cuenta || 'General') !== sourceCuenta) return p;
        const regularPrice = p.isAutoPromo ? Number(p.precioOriginal || p.precioBase || p.precio || 0) : p.precio;
        return {
          ...p,
          cuenta: targetCuenta,
          precio: regularPrice,
          isAutoPromo: false,
          promoLabel: null,
          promoId: null,
          promoType: null,
          isTransferred: true
        };
      };

      setCart(prev => {
        const unsentUpdated = prev
          .filter(p => !p.enviadoCocina && !p.isVirtualDiscount)
          .map(normalizeUnsentMoved);

        if (dbMoveMade && allItemsFromDB) {
          const updatedSent = allItemsFromDB.map(dbItem => mapDBItemToLocal(dbItem));
          const virtualDiscounts = prev.filter(p => p.isVirtualDiscount && (p.cuenta || 'General') !== sourceCuenta);
          return [...updatedSent, ...unsentUpdated, ...virtualDiscounts];
        } else {
          return prev
            .filter(p => !p.isVirtualDiscount || (p.cuenta || 'General') !== sourceCuenta)
            .map(normalizeUnsentMoved);
        }
      });

      if (triggerNotification) {
        triggerNotification(`Cuentas unidas en "${parseAccountName(targetCuenta)}"`, 'success');
      }
      return true;
    } catch (error) {
      if (triggerNotification) triggerNotification("Error al unir las cuentas.", "error");
      return false;
    } finally {
      lockRef.current = false;
      setIsProcessing(false);
    }
  };

  // 🔥 FUNCIÓN PÚBLICA DE UNIÓN DE CUENTAS
  const mergeAccountToCuenta = (sourceCuenta, targetCuenta) => {
    if (!sourceCuenta || !targetCuenta || sourceCuenta === targetCuenta) return Promise.resolve(false);
    if (cuentasPagadasReales.includes(sourceCuenta) || cuentasPagadasReales.includes(targetCuenta)) {
      if (triggerNotification) triggerNotification("No se pueden unir cuentas que ya están cobradas.", "error");
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      if (typeof checkAndExecuteMerge === 'function') {
        checkAndExecuteMerge(
          sourceCuenta,
          targetCuenta,
          async () => {
            const ok = await executeMergeAccountToCuenta(sourceCuenta, targetCuenta);
            resolve(ok);
          },
          () => {
            resolve(false);
          }
        );
      } else {
        executeMergeAccountToCuenta(sourceCuenta, targetCuenta).then(resolve);
      }
    });
  };

  const flattenGroupedItems = (groupedItem) => {
    let leaves = [];
    const traverse = (node) => {
      if (!node) return;
      if (node._groupedItems && Array.isArray(node._groupedItems) && node._groupedItems.length > 0 && node._groupedItems[0] !== node) {
        node._groupedItems.forEach(traverse);
        return;
      }
      leaves.push(node);
    };
    traverse(groupedItem);
    return leaves.length > 0 ? leaves : [groupedItem];
  };

  const toggleDeliveredStatus = async (groupedItem, qtyToDeliver = null) => {
    if (!groupedItem) return;
    const itemsToUpdate = flattenGroupedItems(groupedItem);
    if (itemsToUpdate.length === 0) return;
    
    const currentStatus = itemsToUpdate[0].kitchenStatus;
    if (currentStatus !== 'READY' && currentStatus !== 'DELIVERED') return;
    const newStatus = currentStatus === 'DELIVERED' ? 'READY' : 'DELIVERED';
    
    if (lockRef.current) return;
    lockRef.current = true;
    setIsProcessing(true);

    try {
        const targetQty = qtyToDeliver ? parseInt(qtyToDeliver, 10) : itemsToUpdate.reduce((acc, curr) => acc + curr.qty, 0);
        
        // 1. Actualización optimista inmediata
        setCart(prev => { 
            const newCart = [...prev]; 
            let remainingLocal = targetQty;

            for (const subItem of itemsToUpdate) {
                if (remainingLocal <= 0) break;
                const qtyToAffect = Math.min(subItem.qty, remainingLocal);
                const idx = newCart.findIndex(p => String(p.backendItemId) === String(subItem.backendItemId)); 
                
                if (idx !== -1) {
                    if (qtyToAffect === subItem.qty) {
                        newCart[idx] = { ...newCart[idx], kitchenStatus: newStatus }; 
                    } else {
                        newCart[idx] = { ...newCart[idx], qty: newCart[idx].qty - qtyToAffect };
                        newCart.push({ ...newCart[idx], qty: qtyToAffect, kitchenStatus: newStatus });
                    }
                }
                remainingLocal -= qtyToAffect;
            }
            return newCart; 
        });

        // 2. Peticiones al servidor y sincronización de nuevos IDs en caso de split
        let remainingToDeliver = targetQty;
        let latestOrderItems = null;

        for (const subItem of itemsToUpdate) {
            if (remainingToDeliver <= 0) break;
            const qtyFromThisRow = Math.min(subItem.qty, remainingToDeliver);
            
            if (newStatus === 'DELIVERED') {
                const res = await client.post(`/pos/orders/items/${subItem.backendItemId}/split-deliver`, { qtyToDeliver: qtyFromThisRow });
                if (res.data?.orderItems) latestOrderItems = res.data.orderItems;
            } else {
                await client.put(`/kitchen/tickets/${subItem.backendItemId}/status`, { status: newStatus });
            }
            remainingToDeliver -= qtyFromThisRow;
        }

        if (latestOrderItems) {
            const syncedItems = latestOrderItems.map(dbItem => mapDBItemToLocal(dbItem));
            setCart(prev => {
                const unsentLocal = prev.filter(p => !p.enviadoCocina || p.isVirtualDiscount);
                return [...syncedItems, ...unsentLocal];
            });
        }

    } catch (e) { 
      triggerNotification("No se pudo actualizar el estado de entrega.", "error");
      throw e;
    } finally {
      lockRef.current = false;
      setIsProcessing(false);
    }
  };

  // 🔥 ENTREGAR TODOS LOS PRODUCTOS LISTOS
  const deliverAllActiveItems = async () => {
    if (!activeOrderId) return;
    if (lockRef.current) return;
    lockRef.current = true;
    setIsProcessing(true);
    
    try {
        const itemsListos = cart.filter(item => 
          item.enviadoCocina && 
          item.kitchenStatus === 'READY' && 
          item.status !== 'CANCELLED' &&
          !item.isVirtualDiscount
        );

        if (itemsListos.length === 0) {
            triggerNotification("No hay productos listos para entregar en cocina.", "warning");
            return;
        }

        // 1. Actualización optimista instantánea en pantalla
        setCart(prev => prev.map(item => 
          itemsListos.some(listo => String(listo.backendItemId) === String(item.backendItemId))
          ? { ...item, kitchenStatus: 'DELIVERED' } 
          : item
        ));

        // 2. Ejecución tolerante a fallos individuales (allSettled)
        const results = await Promise.allSettled(
          itemsListos.map(item => 
            client.post(`/pos/orders/items/${item.backendItemId}/split-deliver`, { qtyToDeliver: item.qty })
          )
        );

        const fulfilledWithItems = results
          .filter(r => r.status === 'fulfilled' && r.value?.data?.orderItems)
          .pop();

        if (fulfilledWithItems) {
          const syncedItems = fulfilledWithItems.value.data.orderItems.map(dbItem => mapDBItemToLocal(dbItem));
          setCart(prev => {
            const unsentLocal = prev.filter(p => !p.enviadoCocina || p.isVirtualDiscount);
            return [...syncedItems, ...unsentLocal];
          });
        }
        
        triggerNotification("Productos entregados a la mesa.", "success");
    } catch (error) { 
      triggerNotification("Hubo un error al entregar los productos.", "error");
      throw error; 
    } finally {
      lockRef.current = false;
      setIsProcessing(false);
    }
  };

  const cancelItem = async (item, cancelReason = 'Cancelación desde POS', cancelQty = item?.qty) => {
    if (!item.enviadoCocina) { 
      const remainingCart = cart.filter(p => !(p === item));
      setCart(remainingCart); 
      return { cancelled: true, orderEmptied: false, remainingCart }; 
    }
    
    if (!activeOrderId || !item.backendItemId) return { cancelled: false, orderEmptied: false, remainingCart: cart };
    
    if (lockRef.current) return { cancelled: false, orderEmptied: false, remainingCart: cart };
    lockRef.current = true;
    setIsProcessing(true);

    try {
        const response = await client.put(`/pos/orders/${activeOrderId}/items/${item.backendItemId}/cancel`, { cancelReason, cancelQty });
        
        let remainingCart = [];
        let orderEmptied = false;

        if (Array.isArray(response.data.orderItems)) {
            const updatedCart = response.data.orderItems.map(dbItem => mapDBItemToLocal(dbItem));
            orderEmptied = response.data.orderItems.length === 0;
            const unsentLocalSnapshot = cart.filter(p => !p.enviadoCocina || p.isVirtualDiscount);
            remainingCart = [...updatedCart, ...unsentLocalSnapshot];

            setCart(prev => { 
              const unsentLocal = prev.filter(p => !p.enviadoCocina || p.isVirtualDiscount); 
              return [...updatedCart, ...unsentLocal]; 
            });
        } else {
            remainingCart = cart.filter(p => String(p.backendItemId) !== String(item.backendItemId));
            setCart(prev => prev.filter(p => String(p.backendItemId) !== String(item.backendItemId)));
        }
        
        if (item.isAutoPromo) {
            triggerNotification('Promoción eliminada correctamente.', 'success');
        } else if (response.data.wasRefunded) {
            triggerNotification('Cancelado. Reembolso registrado en caja.', 'success');
        } else {
            triggerNotification('Item cancelado de la orden.', 'success');
        }

        return { cancelled: true, orderEmptied, remainingCart };
    } catch (error) { 
      triggerNotification(error?.response?.data?.message || "Error al cancelar el ítem.", "error");
      throw error; 
    } finally {
      lockRef.current = false;
      setIsProcessing(false);
    }
  };

  const cancelAccountItems = async (cuentaName, cancelReason = 'Cancelación de cuenta') => {
    const targetCuenta = cuentaName || 'General';
    const sentItemsToCancel = cart.filter(
      item => (item.cuenta || 'General') === targetCuenta && item.enviadoCocina && item.status !== 'CANCELLED' && !item.isVirtualDiscount
    );
    const unsentItemsToCancel = cart.filter(
      item => (item.cuenta || 'General') === targetCuenta && !item.enviadoCocina && item.status !== 'CANCELLED' && !item.isVirtualDiscount
    );

    if (sentItemsToCancel.length === 0 && unsentItemsToCancel.length === 0) {
      return { cancelled: false, orderEmptied: false };
    }

    if (sentItemsToCancel.length === 0) {
      setCart(prev => prev.filter(item => (item.cuenta || 'General') !== targetCuenta));
      triggerNotification(`Cuenta ${parseAccountName(targetCuenta)} cancelada.`, 'success');
      return { cancelled: true, orderEmptied: false };
    }

    if (!activeOrderId) {
      setCart(prev => prev.filter(item => (item.cuenta || 'General') !== targetCuenta));
      return { cancelled: true, orderEmptied: false };
    }
    
    if (lockRef.current) return { cancelled: false, orderEmptied: false };
    lockRef.current = true;
    setIsProcessing(true);

    try {
        let latestOrderItems = null;

        for (const item of sentItemsToCancel) {
            const response = await client.put(`/pos/orders/${activeOrderId}/items/${item.backendItemId}/cancel`, { cancelReason, cancelQty: item.qty });
            if (Array.isArray(response?.data?.orderItems)) {
              latestOrderItems = response.data.orderItems;
            }
        }

        if (latestOrderItems !== null) {
          const updatedSentItems = latestOrderItems.map(dbItem => mapDBItemToLocal(dbItem));
          setCart(prev => {
            const otherUnsentAndDiscounts = prev.filter(
              p => (!p.enviadoCocina || p.isVirtualDiscount) && (p.cuenta || 'General') !== targetCuenta
            );
            return [...updatedSentItems, ...otherUnsentAndDiscounts];
          });
        } else {
          setCart(prev => prev.filter(item => (item.cuenta || 'General') !== targetCuenta));
        }
        
        triggerNotification(`Ítems de la cuenta ${parseAccountName(targetCuenta)} cancelados.`, 'success');
        return {
          cancelled: true,
          orderEmptied: latestOrderItems !== null && latestOrderItems.length === 0
        };
    } catch (error) { 
      triggerNotification("Error al cancelar los ítems de la cuenta.", "error");
      throw error; 
    } finally {
      lockRef.current = false;
      setIsProcessing(false);
    }
  };

  const cancelFullOrder = async (cancelReason = 'Cancelación de cuenta completa') => {
    if (!activeOrderId) return;

    if (lockRef.current) return;
    lockRef.current = true;
    setIsProcessing(true);

    try {
        const response = await client.put(`/pos/orders/${activeOrderId}/cancel`, { cancelReason });
        setOrderStatus('CANCELLED');
        setCart(prev => prev.map(item => item.enviadoCocina ? { ...item, status: 'CANCELLED' } : item));
        
        localStorage.removeItem(`lya_paid_${activeOrderId}`); 
        localStorage.removeItem(`lya_phones_${activeOrderId}`);

        if (response.data.refundedAmount > 0) triggerNotification(`Orden cancelada. Reembolso de $${response.data.refundedAmount}.`, 'success');
        else triggerNotification(`Orden anulada correctamente.`, 'success');
    } catch (error) { 
      triggerNotification("Error crítico al anular la orden.", "error");
      throw error; 
    } finally {
      lockRef.current = false;
      setIsProcessing(false);
    }
  };

  const validateAllDelivered = (cuentaName = null) => { 
    const itemsToCheck = cart.filter(c => (cuentaName ? (c.cuenta || 'General') === (cuentaName || 'General') : true) && c.status !== 'CANCELLED' && !c.isVirtualDiscount); 
    if (itemsToCheck.length === 0) return false;
    const hasPendingDelivery = itemsToCheck.some(item => !item.enviadoCocina || ['PENDING', 'PREPARING', 'READY'].includes(item.kitchenStatus));
    return !hasPendingDelivery;
  };

  const payCuenta = async (nombreCuenta, paymentDetails, onComplete) => {
    if (lockRef.current) return;
    lockRef.current = true;
    setIsProcessing(true);

    try {
      const method = paymentDetails?.method || 'efectivo'; 
      const ticketDiscount = getAccountTicketDiscount(nombreCuenta);

      if(activeOrderId) {
        await client.put(`/pos/orders/${activeOrderId}/pay`, { 
          cuentaName: nombreCuenta, 
          isFullPayment: false, 
          paymentMethod: method,
          ticketDiscount
        });
      }
      setPaidAccounts(prev => {
          const newArr = Array.from(new Set([...prev, nombreCuenta]));
          if (activeOrderId) localStorage.setItem(`lya_paid_${activeOrderId}`, JSON.stringify(newArr));
          return newArr;
      });
      if (onComplete) onComplete();
    } catch (error) { 
      if (triggerNotification) triggerNotification(error?.response?.data?.message || "Error al cobrar la cuenta", "error");
      throw error; 
    } finally {
      lockRef.current = false;
      setIsProcessing(false);
    }
  };

  const handleCloseTable = async (onComplete, options = {}) => {
      const opts = (typeof onComplete === 'object' && onComplete !== null) ? onComplete : options;
      const cb = typeof onComplete === 'function' ? onComplete : undefined;
      const { skipBackendClose = false } = opts || {};

      if (lockRef.current) return;
      lockRef.current = true;
      setIsProcessing(true);

      try {
        if (activeOrderId) {
          if (!skipBackendClose) {
            await client.put(`/pos/orders/${activeOrderId}/close`);
          }
          localStorage.removeItem(`lya_phones_${activeOrderId}`);
          localStorage.removeItem(`lya_paid_${activeOrderId}`);
        }
        if (mesaActual?.id) {
          localStorage.removeItem(`lya_draft_${mesaActual.id}`);
        }
        setCart([]); setActiveOrderId(null); setOrderStatus('OPEN'); setPaidAccounts([]);
        if (cb) cb();
      } catch (error) { throw error; }
      finally {
        lockRef.current = false;
        setIsProcessing(false);
      }
  };

  // 🔥 LIBERAR CUENTA / SIGUIENTE VENTA EN MOSTRADOR
  const releaseAccount = async (cuentaName) => {
    if (lockRef.current) return { orderClosed: false, remainingCount: 0 };
    lockRef.current = true;
    setIsProcessing(true);

    const targetAcc = cuentaName || 'General';

    try {
      let orderClosed = false;
      if (activeOrderId) {
        const res = await client.put(`/pos/orders/${activeOrderId}/close-account`, { cuentaName: targetAcc });
        orderClosed = Boolean(res.data?.orderClosed);
      }

      const remainingCart = cart.filter(
        item => (item.cuenta || 'General') !== targetAcc && item.status !== 'CANCELLED' && !item.isVirtualDiscount
      );

      setCart(prev => prev.filter(item => (item.cuenta || 'General') !== targetAcc));

      setPaidAccounts(prev => {
        const updatedPaid = prev.filter(acc => acc !== targetAcc);
        if (activeOrderId) {
          if (updatedPaid.length > 0 && !orderClosed && remainingCart.length > 0) {
            localStorage.setItem(`lya_paid_${activeOrderId}`, JSON.stringify(updatedPaid));
          } else {
            localStorage.removeItem(`lya_paid_${activeOrderId}`);
          }
        }
        return updatedPaid;
      });

      if (orderClosed || remainingCart.length === 0) {
        if (activeOrderId) {
          localStorage.removeItem(`lya_phones_${activeOrderId}`);
          localStorage.removeItem(`lya_paid_${activeOrderId}`);
        }
        if (mesaActual?.id) {
          localStorage.removeItem(`lya_draft_${mesaActual.id}`);
        }
        setCart([]);
        setActiveOrderId(null);
        setOrderStatus('OPEN');
        setPaidAccounts([]);
      }

      return { orderClosed, remainingCount: remainingCart.length };
    } catch (error) {
      throw error;
    } finally {
      lockRef.current = false;
      setIsProcessing(false);
    }
  };

  const handlePrintTicket = async (cuentaName = null) => {
    if (!activeOrderId) return;
    try { await client.post(`/pos/orders/${activeOrderId}/print`, { cuentaName }); } catch (error) {}
  };

  return {
    isSuccess, kitchenSendState, isProcessing,
    simulateKitchenSend, moveItemToCuenta, mergeAccountToCuenta, toggleDeliveredStatus, deliverAllActiveItems,
    cancelItem, cancelAccountItems, cancelFullOrder, payCuenta, handleCheckout, handleCloseTable, handlePrintTicket,
    validateAllDelivered, releaseAccount
  };
};