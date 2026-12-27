// src/App.jsx
import React, { useState, useEffect, useRef } from 'react';
// 🔥 Agregamos Shield, AlertTriangle, AlertCircle y CheckCircle2 para notificaciones Premium Neo-Bento
import { LayoutGrid, ChefHat, Cake, Menu, PieChart, BookOpenCheck, Clock, LogOut, QrCode, Coffee, ChevronDown, Calendar, ShoppingBasket, Settings, Palette, Landmark, Printer, Users, Tags, Wallet, Package, ClipboardCheck, Briefcase, Loader2, Download, RefreshCw, Shield, AlertTriangle, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Toaster, toast } from 'react-hot-toast';
import { useTheme } from './hooks/useTheme';
import { usePWA } from './hooks/usePWA';
import { useUiSize } from './hooks/useUiSize';
import { useNavigate } from 'react-router-dom';
import client from './api/client'; // 🔥 IMPORTANTE: Instancia de Axios para conectar con el backend

// 🔥 IMPORTACIÓN DEL SOCKET PARA EL KILL-SWITCH Y MONITOREO
import { socket } from './api/socket';

// 🎨 Decoraciones ambientales adaptativas (Sidebar + Fondo global derecho)
import { SidebarArtwork, WorkspaceBackdrop } from './components/SystemVisuals';

// Vistas
import { MesasPage } from './modules/cafeteria/views/MesasPage';
import { KitchenPage } from './modules/kitchen/views/KitchenPage';
import { LoginScreen } from './modules/auth/views/LoginScreen';
import PasteleriaDashboard from './modules/pasteleria/views/PasteleriaDashboard';
import PasteleriaCalendar from './modules/pasteleria/views/PasteleriaCalendar';
import PasteleriaConfigPage from './modules/pasteleria/views/PasteleriaConfigPage';
import { MenuManagerPage } from './modules/admin/views/MenuManagerPage';
import { QrControlPage } from './modules/cafeteria/views/QrControlPage';
import { SettingsPage } from './modules/admin/views/SettingsPage';
import { CashRegisterPage } from './modules/cash/views/CashRegisterPage';
import { QuickOpenShiftModal } from './modules/cash/views/components/QuickOpenShiftModal';
import InventoryPage from './modules/inventory/views/InventoryPage';
import { InventoryReconciliationPage } from './modules/inventory/views/InventoryReconciliationPage';
import { ExpensesPage } from './modules/finance/views/ExpensesPage';
import { NetProfitDashboard } from './modules/finance/views/NetProfitDashboard';
import ReportsPage from './modules/reports/views/ReportsPage';

import logoLyA from './assets/logo.jpeg';

const getInitials = (name) => {
  if (!name) return 'US';
  const cleanName = name.trim();
  const words = cleanName.split(/\s+/);
  if (words.length >= 2) {
    return (words[0][1] ? words[0][0] + words[1][0] : words[0].substring(0, 2)).toUpperCase();
  }
  return cleanName.substring(0, 2).toUpperCase();
};

const getValidSavedSession = () => {
  const savedSession = localStorage.getItem('lya_pos_session');
  if (!savedSession) return null;

  try {
    const parsed = JSON.parse(savedSession);
    if (parsed?.userData && new Date().getTime() < parsed.expiresAt) {
      return parsed.userData;
    }
  } catch (e) {}

  // Si expiró o está corrupta, limpiamos todo (incluida la barra izquierda)
  localStorage.removeItem('lya_pos_session');
  localStorage.removeItem('lya_token');
  localStorage.removeItem('lya_user');
  localStorage.removeItem('lya_active_tab');
  localStorage.removeItem('lya_expanded_groups');
  return null;
};

function App() {
  const { isInstallable, promptInstall, isStandalone, needRefresh, updateServiceWorker } = usePWA();
  const navigate = useNavigate();

  // 🔥 PILAR 3: Estado de bloqueo para la actualización de la PWA
  const [isUpdating, setIsUpdating] = useState(false);

  // 🔥 SINCRONIZADOR DEL COLOR DE LA STATUS BAR PARA ANDROID/SAMSUNG
  useEffect(() => {
    const updateMetaColor = () => {
      let metaThemeColor = document.querySelector("meta[name='theme-color']");
      if (!metaThemeColor) {
        metaThemeColor = document.createElement("meta");
        metaThemeColor.name = "theme-color";
        document.head.appendChild(metaThemeColor);
      }
      const root = document.documentElement;
      if (root.classList.contains('dark')) {
        metaThemeColor.content = '#111827';
      } else if (root.classList.contains('theme-lya')) {
        metaThemeColor.content = '#FAF6F0';
      } else {
        metaThemeColor.content = '#F9FAFB';
      }
    };

    updateMetaColor();

    const observer = new MutationObserver(updateMetaColor);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (isStandalone && localStorage.getItem('lya_pwa_mode') === 'client') {
      navigate('/kiosko', { replace: true });
    }
  }, [isStandalone, navigate]);

  const [user, setUser] = useState(() => getValidSavedSession());
  const userRef = useRef(user);
  const isCleaningLogoutRef = useRef(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const [activeTab, setActiveTab] = useState(() => {
    if (!localStorage.getItem('lya_pos_session')) return 'caja';
    return localStorage.getItem('lya_active_tab') || 'caja';
  });

  const [expandedGroups, setExpandedGroups] = useState(() => {
    if (!localStorage.getItem('lya_pos_session')) return [];
    try {
      const savedGroups = localStorage.getItem('lya_expanded_groups');
      return savedGroups ? JSON.parse(savedGroups) : [];
    } catch (e) {
      return [];
    }
  });

  const [globalScroll, setGlobalScroll] = useState(() => {
    const savedScroll = localStorage.getItem('lya_global_scroll');
    return savedScroll ? JSON.parse(savedScroll) : false;
  });

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [currentTime, setCurrentTime] = useState(new Date());

  const { uiSize, setUiSize } = useUiSize();

  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [quickShiftPrompt, setQuickShiftPrompt] = useState({
    isOpen: false,
    message: '',
    resolve: null,
    reject: null,
  });
  const quickShiftPromptRef = useRef(quickShiftPrompt);

  useEffect(() => {
    quickShiftPromptRef.current = quickShiftPrompt;
  }, [quickShiftPrompt]);

  useEffect(() => {
    const handleShiftRequired = (e) => {
      const detail = e.detail || {};
      setQuickShiftPrompt({
        isOpen: true,
        message: detail.message || '',
        resolve: detail.resolve || null,
        reject: detail.reject || null,
      });
    };

    window.addEventListener('cash_shift_required', handleShiftRequired);
    return () => window.removeEventListener('cash_shift_required', handleShiftRequired);
  }, []);

  const { theme } = useTheme();

  // 🔥 Manejador Inteligente de Pantallas (Fuerza tamaño y scroll en móviles)
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);

      if (mobile) {
        setUiSize('small');
        setGlobalScroll(true);
      } else {
        setIsSidebarOpen(false);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (user) {
      localStorage.setItem('lya_active_tab', activeTab);
    }
  }, [activeTab, user]);

  useEffect(() => {
    if (user) {
      localStorage.setItem('lya_expanded_groups', JSON.stringify(expandedGroups));
    }
  }, [expandedGroups, user]);

  useEffect(() => {
    localStorage.setItem('lya_global_scroll', JSON.stringify(globalScroll));
  }, [globalScroll]);

  // 🔥 Sincroniza Fijos / Libre si hay dos pestañas abiertas en el mismo navegador
  useEffect(() => {
    const handleStorageSync = (e) => {
      if (e.key === 'lya_global_scroll' && e.newValue !== null) {
        try {
          setGlobalScroll(JSON.parse(e.newValue));
        } catch (err) {}
      }
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleLogin = (userData) => {
    const now = new Date();
    const expiresAt = now.getTime() + (24 * 60 * 60 * 1000);

    localStorage.setItem('lya_pos_session', JSON.stringify({
      userData,
      expiresAt: expiresAt
    }));

    // 🔥 Garantiza que la barra izquierda siempre arranque limpia, cerrada y en Caja
    localStorage.setItem('lya_active_tab', 'caja');
    localStorage.removeItem('lya_expanded_groups');

    userRef.current = userData;
    setUser(userData);
    setActiveTab('caja');
    setExpandedGroups([]);
    setIsSidebarOpen(false);
    setShowLogoutModal(false);
  };

  // 🔥 ACTUALIZADO: Libera currentDeviceId, evita disparos duplicados y resetea toda la barra lateral
  const performCleanLogout = async (message, isKickout = false) => {
    const currentUser = userRef.current;
    if (!currentUser || isCleaningLogoutRef.current) return;

    isCleaningLogoutRef.current = true;

    try {
      // Si había un modal de apertura rápida esperando respuesta, lo cerramos limpiamente
      if (quickShiftPromptRef.current?.reject) {
        quickShiftPromptRef.current.reject(new Error('SESSION_CLOSED'));
      }
      setQuickShiftPrompt({ isOpen: false, message: '', resolve: null, reject: null });

      // Notificamos al backend de forma limpia si hay usuario activo
      if (currentUser?.id) {
        try {
          const deviceId = localStorage.getItem('lyA_deviceId');
          await client.post('/auth/logout', { userId: currentUser.id, deviceId });
        } catch (err) {
          console.error("Error al notificar logout al servidor:", err);
        }
      }

      localStorage.removeItem('lya_pos_session');
      localStorage.removeItem('lya_token');
      localStorage.removeItem('lya_user');
      localStorage.removeItem('lya_active_tab');
      localStorage.removeItem('lya_expanded_groups');

      userRef.current = null;
      setUser(null);
      setActiveTab('caja');
      setExpandedGroups([]);
      setIsSidebarOpen(false);
      setShowLogoutModal(false);

      if (isKickout) {
        toast(message || "Tu acceso ha sido revocado por el Administrador.", {
          icon: <div className="bg-red-100 dark:bg-red-900/30 p-1 rounded-full"><AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" /></div>,
          style: { background: '#fee2e2', color: '#991b1b', border: '1px solid #f87171' }
        });
      } else {
        toast(message || "Sesión cerrada correctamente.", {
          icon: <div className="bg-emerald-100 dark:bg-emerald-900/30 p-1 rounded-full"><CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" /></div>,
        });
      }
    } finally {
      isCleaningLogoutRef.current = false;
    }
  };

  const handleLogout = async () => {
    await performCleanLogout("Cierre de sesión manual", false);
  };

  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      const savedSession = localStorage.getItem('lya_pos_session');
      if (savedSession) {
        try {
          const { expiresAt } = JSON.parse(savedSession);
          if (new Date().getTime() >= expiresAt) {
            performCleanLogout("Tu sesión de 24 horas ha expirado por seguridad. Vuelve a ingresar.", false);
          }
        } catch (e) {
          performCleanLogout("Sesión inválida", false);
        }
      } else {
        performCleanLogout("Sesión no encontrada", false);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [user]);

  const [isOffline, setIsOffline] = useState(false);
  const isOfflineRef = useRef(false);

  // 🔥 MONITOREO DE RED GLOBAL INTELIGENTE (A prueba de cambios de app en PWA/APK)
  useEffect(() => {
    let disconnectTimeout = null;

    const clearPendingWarning = () => {
      if (disconnectTimeout) {
        clearTimeout(disconnectTimeout);
        disconnectTimeout = null;
      }
    };

    const markOnline = (showSuccessToast = true) => {
      clearPendingWarning();
      if (isOfflineRef.current) {
        isOfflineRef.current = false;
        setIsOffline(false);
        toast.dismiss('socket-err');
        toast.dismiss('net-err');
        toast.dismiss('net-time');
        if (showSuccessToast) {
          toast.success('¡Conexión restablecida con éxito!', { id: 'socket-ok', duration: 2500 });
        }
      }
    };

    const scheduleOfflineWarning = (delayMs = 8000) => {
      // Si la app está minimizada / en otra pantalla, NO disparamos falsas alarmas
      if (document.hidden) return;

      clearPendingWarning();
      disconnectTimeout = setTimeout(() => {
        // Doble verificación antes de mostrar el banner rojo
        if (document.hidden || socket.connected) return;

        if (!isOfflineRef.current) {
          isOfflineRef.current = true;
          setIsOffline(true);
          toast.error('Sin conexión con el servidor. Trabajando en modo local/desconectado...', {
            id: 'socket-err',
            icon: '🔌',
            duration: 4000,
          });
        }
      }, delayMs);
    };

    const handleNetworkError = (e) => {
      if (document.hidden) return; // Ignora peticiones abortadas al minimizar
      isOfflineRef.current = true;
      setIsOffline(true);
      toast.error(e.detail?.message || 'Error de conexión con el servidor', { id: 'net-err', duration: 5000 });
    };

    const handleNetworkTimeout = (e) => {
      if (document.hidden) return;
      isOfflineRef.current = true;
      setIsOffline(true);
      toast.error(e.detail?.message || 'Tiempo de espera agotado', { id: 'net-time', duration: 5000 });
    };

    const handleNetworkOk = () => {
      // Si el backend ya respondió por HTTP, aseguramos despertar el socket y quitar el banner
      if (!socket.connected) {
        socket.connect();
      }
      if (isOfflineRef.current) {
        markOnline(true);
      }
    };

    const handleSocketDisconnect = (reason) => {
      if (reason === 'io client disconnect') return;
      // Margen de 8s para microcortes o reconexiones silenciosas sin parpadear la barra roja
      scheduleOfflineWarning(8000);
    };

    const handleSocketConnect = () => {
      markOnline(true);
    };

    // 🔥 AL VOLVER A LA APP (cambio de pantalla/app en tablet, PWA o APK)
    const handleWakeUp = () => {
      if (document.hidden) {
        // Al salir de la app, cancelamos cualquier temporizador pendiente
        clearPendingWarning();
        return;
      }

      if (socket.connected) {
        // Si ya está conectado, limpiamos cualquier banner que hubiera quedado
        markOnline(true);
      } else {
        // Despertamos el socket de inmediato y damos 7s de gracia antes de avisar
        socket.connect();
        scheduleOfflineWarning(7000);
      }
    };

    const handleBrowserOffline = () => {
      scheduleOfflineWarning(2000);
    };

    // 🔥 RESPALDO ANTI-BLOQUEO: si el banner está visible, verifica cada 4s y fuerza reconexión
    const recoveryInterval = setInterval(() => {
      if (!isOfflineRef.current || document.hidden) return;
      if (socket.connected) {
        markOnline(true);
      } else if (navigator.onLine) {
        socket.connect();
      }
    }, 4000);

    window.addEventListener('network_error', handleNetworkError);
    window.addEventListener('network_timeout', handleNetworkTimeout);
    window.addEventListener('network_ok', handleNetworkOk);
    window.addEventListener('online', handleWakeUp);
    window.addEventListener('offline', handleBrowserOffline);
    window.addEventListener('focus', handleWakeUp);
    window.addEventListener('pageshow', handleWakeUp);
    document.addEventListener('visibilitychange', handleWakeUp);

    socket.on('disconnect', handleSocketDisconnect);
    socket.on('connect', handleSocketConnect);

    // Si al montar el componente el socket ya venía conectado, aseguramos estado limpio
    if (socket.connected) {
      markOnline(false);
    }

    return () => {
      clearPendingWarning();
      clearInterval(recoveryInterval);
      window.removeEventListener('network_error', handleNetworkError);
      window.removeEventListener('network_timeout', handleNetworkTimeout);
      window.removeEventListener('network_ok', handleNetworkOk);
      window.removeEventListener('online', handleWakeUp);
      window.removeEventListener('offline', handleBrowserOffline);
      window.removeEventListener('focus', handleWakeUp);
      window.removeEventListener('pageshow', handleWakeUp);
      document.removeEventListener('visibilitychange', handleWakeUp);
      socket.off('disconnect', handleSocketDisconnect);
      socket.off('connect', handleSocketConnect);
    };
  }, []);

  useEffect(() => {
    const handleAuthError = (e) => {
      const detail = e.detail || {};
      performCleanLogout(detail.message, detail.isKickout);
    };

    const handleRbacError = (e) => {
      toast(e.detail?.message || "Acción denegada por seguridad", {
        icon: <div className="bg-amber-100 dark:bg-amber-900/30 p-1 rounded-full"><Shield className="w-5 h-5 text-amber-600 dark:text-amber-400" /></div>,
      });
    };

    window.addEventListener('auth_error', handleAuthError);
    window.addEventListener('rbac_error', handleRbacError);

    return () => {
      window.removeEventListener('auth_error', handleAuthError);
      window.removeEventListener('rbac_error', handleRbacError);
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    const joinRoom = () => socket.emit('join_user_room', user.id);

    joinRoom();

    socket.on('connect', joinRoom);

    const handleKickout = (data) => {
      if (data.userId === user.id) {
        performCleanLogout("Tu acceso ha sido revocado por el Administrador.", true);
      }
    };

    // 🔥 TIEMPO REAL: Actualiza nombre, usuario y rol/permisos en vivo sin recargar
    const handleProfileUpdated = (data) => {
      if (!data?.user || data.user.id !== user.id) return;

      const updatedUserData = { ...user, ...data.user };
      const roleChanged = data.user.role && data.user.role !== user.role;

      const savedSession = localStorage.getItem('lya_pos_session');
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession);
          localStorage.setItem('lya_pos_session', JSON.stringify({
            ...parsed,
            userData: updatedUserData
          }));
        } catch (e) {}
      }

      const savedLegacyUser = localStorage.getItem('lya_user');
      if (savedLegacyUser) {
        try {
          const parsedLegacy = JSON.parse(savedLegacyUser);
          localStorage.setItem('lya_user', JSON.stringify({
            ...parsedLegacy,
            ...data.user
          }));
        } catch (e) {}
      }

      setUser(updatedUserData);

      if (roleChanged) {
        toast(`Tu rol ha sido actualizado a ${data.user.role}.`, {
          icon: <div className="bg-blue-100 dark:bg-blue-900/30 p-1 rounded-full"><Shield className="w-5 h-5 text-blue-600 dark:text-blue-400" /></div>,
        });
      }
    };

    socket.on('auth:kickout', handleKickout);
    socket.on('auth:profile_updated', handleProfileUpdated);

    return () => {
      socket.off('connect', joinRoom);
      socket.off('auth:kickout', handleKickout);
      socket.off('auth:profile_updated', handleProfileUpdated);
    };
  }, [user]);

  const formattedTime = currentTime.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const formattedDate = currentTime.toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const menuConfig = [
    { id: 'caja', label: 'Caja', icon: Wallet },
    { id: 'reportes', label: 'Reportes', icon: PieChart },
    {
      id: 'cafeteria_group',
      label: 'Cafetería',
      icon: Coffee,
      isGroup: true,
      children: [
        { id: 'mesas', label: 'Mesas / Llevar', icon: LayoutGrid },
        { id: 'qr', label: 'Control QR', icon: QrCode },
        { id: 'cocina', label: 'Cocina', icon: ChefHat },
        { id: 'ajustes', label: 'Gestor Menú', icon: BookOpenCheck },
      ]
    },
    {
      id: 'pasteleria_group',
      label: 'Pastelería',
      icon: Cake,
      isGroup: true,
      children: [
        { id: 'pedidos', label: 'Pedidos', icon: ShoppingBasket },
        { id: 'agenda', label: 'Agenda', icon: Calendar },
        { id: 'catalogo', label: 'Catálogo', icon: Tags },
      ]
    },
    {
      id: 'inventario_group',
      label: 'Inventario',
      icon: Package,
      isGroup: true,
      children: [
        { id: 'inventario', label: 'Almacén', icon: Package },
        { id: 'arqueo', label: 'Arqueo Insumos', icon: ClipboardCheck },
      ]
    },
    {
      id: 'finanzas_group',
      label: 'Finanzas',
      icon: PieChart,
      isGroup: true,
      children: [
        { id: 'cuentas', label: 'Cuentas Bancarias', icon: Landmark },
        { id: 'egresos', label: 'Gastos Operativos', icon: Briefcase },
        { id: 'dashboard', label: 'Ganancias Netas', icon: Landmark },
      ]
    },
    {
      id: 'personal_group',
      label: 'Personal',
      icon: Users,
      isGroup: true,
      children: [
        { id: 'usuarios', label: 'Accesos y Roles', icon: Shield },
      ]
    },
    {
      id: 'sistema_group',
      label: 'Sistema',
      icon: Settings,
      isGroup: true,
      children: [
        { id: 'interfaz', label: 'Pantalla', icon: Palette },
        { id: 'hardware', label: 'Hardware', icon: Printer },
      ]
    }
  ];

  useEffect(() => {
    if (!user) {
      document.title = '𝓛𝔂𝓪 | Login';
      return;
    }

    let currentTitle = '𝓛𝔂𝓪 | POS';

    for (const group of menuConfig) {
      if (group.id === activeTab) {
        currentTitle = `𝓛𝔂𝓪 | ${group.label}`;
        break;
      }
      if (group.children) {
        const child = group.children.find(c => c.id === activeTab);
        if (child) {
          const cleanLabel = child.label.split(' / ')[0];
          currentTitle = `𝓛𝔂𝓪 | ${cleanLabel}`;
          break;
        }
      }
    }

    document.title = currentTitle;
  }, [activeTab, user]);

  const visibleMenuConfig = menuConfig.filter(group => {
    if (['finanzas_group', 'personal_group', 'inventario_group', 'reportes'].includes(group.id) && user?.role === 'Empleado') {
      return false;
    }
    return true;
  });

  useEffect(() => {
    const adminOnlyTabs = [
      'usuarios',
      'cuentas',
      'egresos',
      'dashboard',
      'reportes',
      'inventario',
      'arqueo'
    ];

    if (user?.role === 'Empleado' && adminOnlyTabs.includes(activeTab)) {
      setActiveTab('mesas');
    }
  }, [user, activeTab]);

  const toggleGroup = (groupId) => {
    setExpandedGroups(prev =>
      prev.includes(groupId) ? prev.filter(id => id !== groupId) : [...prev, groupId]
    );
  };

  const renderMenuItem = (item, isNested = false) => {
    const isActive = activeTab === item.id;
    return (
      <motion.button
        whileTap={{ scale: 0.95 }}
        key={item.id}
        onClick={() => {
          setActiveTab(item.id);
          if (window.innerWidth < 768) setIsSidebarOpen(false);
        }}
        className={`flex items-center gap-3 py-3 rounded-xl transition-all relative overflow-hidden outline-none w-full ${isNested ? 'px-3 pl-11' : 'px-3'} ${
          isActive
            ? 'bg-orange-500/10 dark:bg-orange-500/20 lya:bg-lya-secondary/20 text-orange-600 dark:text-orange-400 lya:text-lya-secondary font-bold'
            : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60 md:hover:bg-gray-100 dark:md:hover:bg-gray-700/50 lya:md:hover:bg-lya-bg md:hover:text-gray-800 dark:md:hover:text-gray-200 lya:md:hover:text-lya-text'
        }`}
      >
        <div className="shrink-0 flex items-center justify-center w-6">
          <item.icon size={isNested ? 18 : 20} className={isActive ? 'stroke-[2.5px]' : 'stroke-2'} />
        </div>
        <span className="whitespace-nowrap">{item.label}</span>
        {isActive && (
          <motion.div
            layoutId="activeIndicator"
            className="absolute left-0 top-0 bottom-0 my-auto w-1 h-[70%] bg-orange-500 lya:bg-lya-secondary rounded-r-full"
          />
        )}
      </motion.button>
    );
  };

  return (
    <>
      <Toaster
        position="top-center"
        containerStyle={{
          top: 32,
        }}
        toastOptions={{
          duration: 4000,
          className: 'shadow-2xl',
          style: {
            background: theme === 'dark' ? 'rgba(31, 41, 55, 0.95)' : theme === 'lya' ? 'rgba(253, 248, 245, 0.95)' : 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(16px)',
            color: theme === 'dark' ? '#f3f4f6' : theme === 'lya' ? '#4A2B29' : '#1f2937',
            borderRadius: '9999px',
            border: '1px solid',
            borderColor: theme === 'dark' ? 'rgba(55, 65, 81, 0.5)' : theme === 'lya' ? 'rgba(230, 204, 178, 0.5)' : 'rgba(229, 231, 235, 0.5)',
            fontWeight: 'bold',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            padding: '12px 24px',
            textAlign: 'center',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          },
          success: {
            style: {
              borderColor: theme === 'lya' ? 'rgba(212, 163, 115, 0.4)' : 'rgba(16, 185, 129, 0.4)',
            },
            iconTheme: {
              primary: theme === 'lya' ? '#D4A373' : '#10b981',
              secondary: theme === 'dark' ? '#1f2937' : '#ffffff'
            },
          },
          error: {
            style: {
              borderColor: 'rgba(239, 68, 68, 0.4)',
            },
            iconTheme: {
              primary: '#ef4444',
              secondary: theme === 'dark' ? '#1f2937' : '#ffffff'
            },
          }
        }}
      />

      {!user ? (
        <LoginScreen onLogin={handleLogin} />
      ) : (
        <div className="h-[100dvh] w-full flex flex-col bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg text-gray-800 dark:text-gray-100 lya:text-lya-text font-sans overflow-hidden transition-colors duration-300 relative">

          {/* 🔥 BANNER PERSISTENTE DE ALERTA DE RED (Abarca todo el sistema) */}
          <AnimatePresence>
            {isOffline && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="bg-red-600 text-white px-4 py-2 text-xs font-black flex items-center justify-center gap-2 shadow-md z-[99999] shrink-0"
              >
                <AlertTriangle size={16} className="animate-bounce" />
                <span>ATENCIÓN: Se ha perdido la conexión con los servidores o internet. Los cambios podrían no guardarse.</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex flex-1 overflow-hidden relative">

            {/* 🔥 BACKDROP PARA EL MENÚ EN MÓVILES */}
            <AnimatePresence>
              {isMobile && isSidebarOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => setIsSidebarOpen(false)}
                  className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm z-[40]"
                />
              )}
            </AnimatePresence>

            {/* 🔥 SIDEBAR Z-[50] EN MÓVILES */}
            <motion.aside
              initial={false}
              animate={{
                x: isMobile ? (isSidebarOpen ? 0 : '-100%') : 0
              }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 bottom-0 left-0 w-[240px] md:relative h-full bg-white dark:bg-gray-800 lya:bg-lya-surface md:border-r border-gray-200 dark:border-gray-800 lya:border-lya-border/40 shadow-2xl md:shadow-none z-[50] md:z-30 shrink-0 overflow-hidden transition-colors duration-300 flex flex-col"
            >
              <div className="w-[240px] flex flex-col h-full relative">
                {/* 🎨 Decoración ambiental fija del espacio vacío */}
                <SidebarArtwork hasExpandedMenu={expandedGroups.length > 0} />

                <div className="relative h-16 flex items-center justify-between px-6 border-b border-gray-100 dark:border-gray-700/50 lya:border-lya-border/30 shrink-0">
                  <div className="flex items-center">
                    <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-orange-500/20 dark:border-gray-600 lya:border-lya-primary shadow-sm bg-white flex items-center justify-center shrink-0">
                      <img
                        src={logoLyA}
                        alt="Logo 𝓛𝔂𝓪"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="ml-3 font-bold text-gray-700 dark:text-gray-200 lya:text-lya-text uppercase tracking-tight text-sm">Menú Principal</span>
                  </div>

                  {/* 🔥 BOTÓN DE CERRAR EN MÓVILES */}
                  {isMobile && (
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      onClick={() => setIsSidebarOpen(false)}
                      className="p-2 -mr-2 bg-gray-100 dark:bg-gray-700 lya:bg-lya-bg text-gray-500 dark:text-gray-300 lya:text-lya-text/70 rounded-full outline-none"
                    >
                      <X size={18} />
                    </motion.button>
                  )}
                </div>

                <nav className="relative flex-1 py-4 flex flex-col gap-1.5 px-3 overflow-y-auto custom-scrollbar">
                  {visibleMenuConfig.map((item) => {
                    if (item.isGroup) {
                      const isExpanded = expandedGroups.includes(item.id);
                      const hasActiveChild = item.children.some(child => child.id === activeTab);

                      return (
                        <div key={item.id} className="flex flex-col w-full">
                          <motion.button
                            whileTap={{ scale: 0.95 }}
                            onClick={() => toggleGroup(item.id)}
                            className={`flex items-center justify-between px-3 py-3 rounded-xl transition-all relative overflow-hidden outline-none w-full ${
                              hasActiveChild && !isExpanded
                                ? 'text-orange-600 dark:text-orange-400 lya:text-lya-secondary font-bold bg-orange-500/5 dark:bg-orange-500/10 lya:bg-lya-secondary/10'
                                : 'text-gray-700 dark:text-gray-200 lya:text-lya-text font-bold md:hover:bg-gray-100 dark:md:hover:bg-gray-700/50 lya:md:hover:bg-lya-bg'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className="shrink-0 flex items-center justify-center w-6">
                                <item.icon size={20} className="stroke-2" />
                              </div>
                              <span className="whitespace-nowrap">{item.label}</span>
                            </div>
                            <motion.div
                              animate={{ rotate: isExpanded ? 180 : 0 }}
                              transition={{ duration: 0.2 }}
                            >
                              <ChevronDown size={16} className="text-gray-400 dark:text-gray-500 lya:text-lya-text/60" />
                            </motion.div>
                          </motion.button>

                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.3, ease: "easeInOut" }}
                                className="overflow-hidden"
                              >
                                <div className="flex flex-col gap-1 mt-1">
                                  {item.children.map(child => renderMenuItem(child, true))}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    }
                    return renderMenuItem(item);
                  })}
                </nav>

                <div className="relative p-4 border-t border-gray-100 dark:border-gray-700/50 lya:border-lya-border/30 bg-gray-50/75 dark:bg-gray-800/80 lya:bg-lya-surface/90 backdrop-blur-sm space-y-3">

                  {!isStandalone && isInstallable && (
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        localStorage.setItem('lya_pwa_mode', 'admin');
                        promptInstall();
                      }}
                      className="w-full flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:bg-black dark:hover:bg-gray-100 transition-colors text-sm font-bold outline-none shadow-md"
                    >
                      <Download size={16} />
                      Instalar App
                    </motion.button>
                  )}

                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setShowLogoutModal(true)}
                    className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-gray-200 dark:border-gray-700 lya:border-red-200 text-red-500 md:hover:bg-red-50 dark:md:hover:bg-red-900/10 transition-colors text-sm font-bold outline-none"
                  >
                    <LogOut size={16} />
                    Cerrar Sesión
                  </motion.button>
                </div>
              </div>
            </motion.aside>

            {/* 🎨 Wrapper maestro derecho: mantiene el fondo fijo incluso con globalScroll = true */}
            <div className="relative flex-1 h-full overflow-hidden flex flex-col w-full md:w-auto md:shrink bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg transition-colors duration-300">
              <WorkspaceBackdrop />

              {/* ⚠️ Sin z-index aquí para NO atrapar los modales (fixed) detrás del sidebar */}
              <div className={`flex flex-col relative w-full flex-1 ${globalScroll ? 'h-full overflow-y-auto custom-scrollbar' : 'h-full overflow-hidden'}`}>

                <header className={`h-16 bg-white/50 dark:bg-gray-800/50 lya:bg-lya-surface/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 lya:border-lya-border/30 flex items-center justify-between px-3 sm:px-6 shrink-0 transition-colors duration-300 relative ${globalScroll ? 'z-10' : 'z-10 sticky top-0'}`}>
                  <div className="flex items-center gap-2 sm:gap-4">
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                      className="md:hidden p-2 bg-white dark:bg-gray-800 lya:bg-lya-bg md:hover:bg-gray-100 dark:md:hover:bg-gray-700 lya:md:hover:bg-lya-surface text-gray-600 dark:text-gray-300 lya:text-lya-text rounded-lg transition-colors shadow-sm border border-gray-200 dark:border-gray-700 lya:border-lya-border/30 outline-none"
                    >
                      <Menu size={20} />
                    </motion.button>

                    <div className="flex items-center ml-1">
                      <span
                        className="text-2xl sm:text-3xl text-gray-900 dark:text-white lya:text-lya-text pb-1 font-bold"
                        style={{ letterSpacing: '-0.11em', transform: 'scaleX(0.95)' }}
                      >
                        𝓛𝔂α
                      </span>
                    </div>

                    <div className="hidden sm:block h-6 w-px bg-gray-300 dark:bg-gray-700 lya:bg-lya-border/40 mx-1"></div>

                    <h2 className="text-lg font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 capitalize hidden sm:block">
                      {menuConfig.find(g => g.id === activeTab)?.label ||
                        menuConfig.reduce((encontrado, grupo) => encontrado || grupo.children?.find(c => c.id === activeTab), null)?.label ||
                        'Sistema'}
                    </h2>
                  </div>

                  <div className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center justify-center pointer-events-none w-max">
                    <div className="flex items-center gap-1 sm:gap-1.5 text-gray-900 dark:text-gray-100 lya:text-lya-text">
                      <Clock className="w-3 h-3 sm:w-4 sm:h-4 text-orange-500 lya:text-lya-secondary" />
                      <span className="text-sm sm:text-lg font-bold leading-none">{formattedTime}</span>
                    </div>
                    <span className="text-[9px] sm:text-xs font-medium text-gray-400 dark:text-gray-500 lya:text-lya-text/50 capitalize mt-0.5 hidden min-[380px]:block">
                      {formattedDate}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-4">
                    <motion.div whileTap={{ scale: 0.98 }} className="flex items-center gap-3 bg-white dark:bg-gray-700/50 lya:bg-lya-bg px-2 sm:px-3 py-1.5 rounded-full border border-gray-100 dark:border-gray-700 lya:border-lya-border/30 shadow-sm transition-colors cursor-pointer md:hover:bg-gray-50 dark:md:hover:bg-gray-600 lya:md:hover:opacity-80">
                      <div className="text-right hidden sm:block">
                        <p className="text-xs font-bold text-gray-700 dark:text-gray-200 lya:text-lya-text leading-none">
                          {user?.fullName ? user.fullName.split(' ')[0] : (user?.username || 'Admin')}
                        </p>
                        <p className="text-[10px] text-gray-400 dark:text-gray-500 lya:text-lya-text/50">
                          {user?.role || 'Administrador'}
                        </p>
                      </div>

                      <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden border-2 border-white dark:border-gray-600 lya:border-lya-surface shadow-sm shrink-0 flex items-center justify-center text-white text-xs font-bold uppercase ${
                        user?.role === 'Administrador'
                          ? 'bg-purple-600 dark:bg-purple-500'
                          : 'bg-blue-600 lya:bg-lya-primary'
                      }`}>
                        {getInitials(user?.fullName || user?.username)}
                      </div>
                    </motion.div>
                  </div>
                </header>

                <main className={`lya-workspace-main flex-1 relative transition-colors ${globalScroll ? 'overflow-visible' : 'overflow-hidden'}`}>
                  {activeTab === 'mesas' && <MesasPage globalScroll={globalScroll} />}
                  {activeTab === 'qr' && <QrControlPage />}
                  {activeTab === 'cocina' && <KitchenPage />}
                  {activeTab === 'pedidos' && <PasteleriaDashboard />}
                  {activeTab === 'agenda' && <PasteleriaCalendar />}
                  {activeTab === 'catalogo' && <PasteleriaConfigPage />}
                  {activeTab === 'ajustes' && <MenuManagerPage />}
                  {activeTab === 'caja' && <CashRegisterPage user={user} />}

                  {activeTab === 'inventario' && <InventoryPage />}
                  {activeTab === 'arqueo' && <InventoryReconciliationPage />}

                  {activeTab === 'egresos' && <ExpensesPage />}
                  {activeTab === 'dashboard' && <NetProfitDashboard />}

                  {['usuarios', 'interfaz', 'cuentas', 'hardware'].includes(activeTab) && (
                    <SettingsPage
                      uiSize={uiSize}
                      setUiSize={setUiSize}
                      activeTab={activeTab}
                      globalScroll={globalScroll}
                      setGlobalScroll={setGlobalScroll}
                    />
                  )}

                  {activeTab === 'reportes' && <ReportsPage />}
                </main>

                {/* MODAL DE ACTUALIZACIÓN DE SISTEMA */}
                <AnimatePresence>
                  {needRefresh && (
                    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, ease: "easeOut" }}
                        className="bg-white dark:bg-gray-800 lya:bg-lya-surface rounded-[2.5rem] shadow-2xl p-6 w-full max-w-sm border border-blue-500/20 dark:border-blue-500/30 lya:border-lya-primary/30 text-center flex flex-col items-center"
                      >
                        <div className="w-16 h-16 bg-blue-100 dark:bg-blue-500/20 text-blue-500 lya:text-lya-primary rounded-full flex items-center justify-center mb-4">
                          <RefreshCw size={32} strokeWidth={2.5} />
                        </div>
                        <h3 className="text-xl font-bold text-gray-900 dark:text-white lya:text-lya-text mb-2 text-center">
                          ¡Actualización del Sistema!
                        </h3>
                        <p className="text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mb-6 text-sm text-center px-2">
                          Hay una nueva versión de LyA POS con mejoras en rendimiento. Por favor, actualiza ahora para seguir operando sin problemas.
                        </p>
                        <motion.button
                          whileTap={!isUpdating ? { scale: 0.95 } : {}}
                          onClick={async () => {
                            if (isUpdating) return;
                            setIsUpdating(true);
                            try {
                              await new Promise(resolve => setTimeout(resolve, 600));
                              await updateServiceWorker(true);
                            } catch (error) {
                              console.error("Error al actualizar la PWA:", error);
                              setIsUpdating(false);
                              toast.error("Error al actualizar. Intenta recargar manualmente.");
                            }
                          }}
                          disabled={isUpdating}
                          className="w-full py-3 rounded-2xl font-bold text-white bg-blue-500 lya:bg-lya-primary md:hover:bg-blue-600 lya:md:hover:opacity-90 transition-colors flex items-center justify-center gap-2 disabled:opacity-80 disabled:cursor-not-allowed outline-none"
                        >
                          {isUpdating ? (
                            <>
                              <Loader2 size={20} className="animate-spin" />
                              <span>Actualizando sistema...</span>
                            </>
                          ) : (
                            <>
                              <RefreshCw size={20} />
                              <span>Actualizar Ahora</span>
                            </>
                          )}
                        </motion.button>
                      </motion.div>
                    </div>
                  )}
                </AnimatePresence>

                {/* MODAL DE CERRAR SESIÓN */}
                <AnimatePresence>
                  {showLogoutModal && (
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, ease: "easeOut" }}
                        className="bg-white dark:bg-gray-800 lya:bg-lya-surface rounded-[2.5rem] shadow-2xl p-6 w-full max-w-sm border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 text-center flex flex-col items-center"
                      >
                        <div className="w-16 h-16 bg-red-100 dark:bg-red-500/20 text-red-500 rounded-full flex items-center justify-center mb-4">
                          <LogOut size={32} strokeWidth={2.5} />
                        </div>
                        <h3 className="text-xl font-bold text-gray-900 dark:text-white lya:text-lya-text mb-2 text-center">
                          ¿Cerrar Sesión?
                        </h3>
                        <p className="text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mb-6 text-sm text-center px-2">
                          Tendrás que volver a ingresar tus credenciales para acceder al sistema POS.
                        </p>
                        <div className="flex gap-3 w-full">
                          <motion.button
                            whileTap={{ scale: 0.95 }}
                            onClick={() => !isLoggingOut && setShowLogoutModal(false)}
                            disabled={isLoggingOut}
                            className="flex-1 py-3 rounded-2xl font-bold text-gray-700 dark:bg-gray-700 dark:text-gray-300 bg-gray-100 md:hover:bg-gray-200 dark:md:hover:bg-gray-600 transition-colors disabled:opacity-50 outline-none"
                          >
                            Cancelar
                          </motion.button>
                          <motion.button
                            whileTap={!isLoggingOut ? { scale: 0.95 } : {}}
                            onClick={async () => {
                              setIsLoggingOut(true);
                              try {
                                await new Promise(r => setTimeout(r, 800));
                                await handleLogout();
                              } finally {
                                setIsLoggingOut(false);
                              }
                            }}
                            disabled={isLoggingOut}
                            className="flex-1 py-3 rounded-2xl font-bold text-white bg-red-500 md:hover:bg-red-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-80 disabled:cursor-not-allowed outline-none"
                          >
                            {isLoggingOut ? (
                              <>
                                <Loader2 size={20} className="animate-spin" />
                                <span>Saliendo...</span>
                              </>
                            ) : (
                              'Sí, salir'
                            )}
                          </motion.button>
                        </div>
                      </motion.div>
                    </div>
                  )}
                </AnimatePresence>

                {/* MODAL RÁPIDO GLOBAL DE APERTURA DE TURNO AL COBRAR CON CAJA CERRADA */}
                <QuickOpenShiftModal
                  isOpen={quickShiftPrompt.isOpen}
                  user={user}
                  promptMessage={quickShiftPrompt.message}
                  isFromPaymentBlock={true}
                  onClose={() => {
                    const rejectFn = quickShiftPrompt.reject;
                    setQuickShiftPrompt({ isOpen: false, message: '', resolve: null, reject: null });
                    if (rejectFn) rejectFn(new Error('OPEN_SHIFT_CANCELLED'));
                  }}
                  onSuccess={(openedShift) => {
                    const resolveFn = quickShiftPrompt.resolve;
                    setQuickShiftPrompt({ isOpen: false, message: '', resolve: null, reject: null });
                    if (resolveFn) resolveFn(openedShift);
                  }}
                />

              </div>
            </div>

          </div>
        </div>
      )}
    </>
  );
}

export default App;