// src/modules/admin/views/settings-tabs/UsersTab.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom'; // 🔥 FIX: Súper poder para cubrir toda la pantalla
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users, Shield, ShieldCheck, Briefcase, LayoutGrid, Mail, Eye, EyeOff,
  Loader2, Save, Edit2, UserX, UserCheck, Info, List, ArchiveRestore, X, Check
} from 'lucide-react';
import client from '../../../../api/client';
import { socket } from '../../../../api/socket';

// 🔥 Jerarquía de roles (menor número = aparece primero)
const ROLE_PRIORITY = {
  Administrador: 1,
  Empleado: 2,
};

const sortUsersByRole = (users, currentUserId) => {
  return [...users].sort((a, b) => {
    const priorityA = ROLE_PRIORITY[a?.role] ?? 99;
    const priorityB = ROLE_PRIORITY[b?.role] ?? 99;
    if (priorityA !== priorityB) return priorityA - priorityB;

    // Mantener la sesión propia ("Tú") primero dentro de su mismo rol
    if (currentUserId) {
      if (a.id === currentUserId) return -1;
      if (b.id === currentUserId) return 1;
    }

    // 🔥 Desempate estable para que las tarjetas nunca salten de orden tras un UPDATE en PostgreSQL
    const dateA = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
    const dateB = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (dateA !== dateB) return dateA - dateB;

    const nameCompare = (a?.fullName || '').localeCompare(b?.fullName || '', 'es', { sensitivity: 'base' });
    if (nameCompare !== 0) return nameCompare;

    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
};

const ROLE_FILTERS = [
  {
    id: 'ALL',
    label: 'Todos',
    icon: LayoutGrid,
    activeClass: 'bg-blue-600 dark:bg-blue-600 lya:bg-lya-primary text-white lya:text-lya-surface border-transparent shadow-lg shadow-blue-500/30 dark:shadow-blue-900/40 lya:shadow-lya-primary/30',
    activeIconClass: 'text-white lya:text-lya-surface shrink-0',
    activeBadgeClass: 'bg-white/25 text-white lya:text-lya-surface',
  },
  {
    id: 'Administrador',
    label: 'Administradores',
    icon: ShieldCheck,
    activeClass: 'bg-purple-600 dark:bg-purple-500 text-white border-transparent shadow-lg shadow-purple-500/30 dark:shadow-purple-900/40',
    activeIconClass: 'text-white shrink-0',
    activeBadgeClass: 'bg-white/25 text-white',
  },
  {
    id: 'Empleado',
    label: 'Empleados',
    icon: Briefcase,
    activeClass: 'bg-blue-600 dark:bg-blue-600 lya:bg-lya-primary text-white lya:text-lya-surface border-transparent shadow-lg shadow-blue-500/30 dark:shadow-blue-900/40 lya:shadow-lya-primary/30',
    activeIconClass: 'text-white lya:text-lya-surface shrink-0',
    activeBadgeClass: 'bg-white/25 text-white lya:text-lya-surface',
  },
];

const StatCard = ({ title, value, icon: Icon, borderClass, iconColors, onClick, isActive }) => (
  <div 
    onClick={onClick}
    className={`bg-white dark:bg-gray-800 lya:bg-lya-surface rounded-2xl p-4 shadow-sm border-l-4 flex justify-between items-center transition-all ${onClick ? 'cursor-pointer active:scale-95 md:hover:shadow-md' : ''} ${borderClass} ${isActive ? 'ring-1 ring-gray-200 dark:ring-gray-700 lya:ring-lya-border/50 shadow-md opacity-100 scale-[1.02]' : 'opacity-90 md:hover:opacity-100'}`}
  >
    <div>
      <p className="text-[10px] font-black text-gray-500 dark:text-gray-400 lya:text-lya-text/60 uppercase tracking-widest mb-1">{title}</p>
      <h3 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text">{value}</h3>
    </div>
    <div className={`p-2.5 rounded-xl bg-opacity-10 dark:bg-opacity-20 lya:bg-opacity-20 ${iconColors.bg}`}>
      <Icon size={20} className={iconColors.text} />
    </div>
  </div>
);

// COMPONENTE VISUAL NEO-BENTO PARA EL CHECKLIST
const RequirementItem = ({ isValid, text }) => (
  <div className="flex items-center gap-2">
    <motion.div
      initial={false}
      animate={{
        backgroundColor: isValid ? '#10b981' : '#f3f4f6', 
        color: isValid ? '#ffffff' : '#9ca3af',
        scale: isValid ? [1, 1.2, 1] : 1
      }}
      transition={{ duration: 0.3 }}
      className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 dark:bg-gray-700"
    >
      {isValid ? <Check size={10} strokeWidth={4} /> : <X size={10} strokeWidth={3} />}
    </motion.div>
    <span className={`text-[11px] transition-colors ${isValid ? 'text-gray-800 dark:text-white font-bold' : 'text-gray-400 dark:text-gray-500 font-medium'}`}>
      {text}
    </span>
  </div>
);

export const UsersTab = ({ showNotification, globalScroll }) => {
  const [systemUsers, setSystemUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null); // 🔥 ESTADO PARA SABER QUIÉN SOY YO
  const [userForm, setUserForm] = useState({ id: '', fullName: '', username: '', email: '', password: '', role: 'Empleado', isActive: true });
  const [editingUserId, setEditingUserId] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  
  // ESTADOS DEL CHECKLIST DE CONTRASEÑA
  const [pwdReqs, setPwdReqs] = useState({ length: false, upper: false, lower: false, number: false, special: false });
  
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const [mobileView, setMobileView] = useState('list');
  const [isTrashModalOpen, setIsTrashModalOpen] = useState(false);

  // 🔥 FILTROS DE ROL (Activos y Modal de Suspendidos)
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('ALL');
  const [trashRoleFilter, setTrashRoleFilter] = useState('ALL');

  const upsertUserInState = (incomingUser) => {
    if (!incomingUser?.id) return;
    setSystemUsers((prev) => {
      const exists = prev.some((u) => u.id === incomingUser.id);
      if (exists) {
        return prev.map((u) => (u.id === incomingUser.id ? { ...u, ...incomingUser } : u));
      }
      return [...prev, incomingUser];
    });
    setCurrentUser((prev) =>
      prev && prev.id === incomingUser.id ? { ...prev, ...incomingUser } : prev
    );
  };

  useEffect(() => {
    // 🔥 Leemos la sesión para saber qué usuario está conectado actualmente
    const session = localStorage.getItem('lya_pos_session');
    if (session) {
      try {
        setCurrentUser(JSON.parse(session).userData);
      } catch (e) {}
    }
    fetchUsers(true);
  }, []);

  // 🔥 SINCRONIZACIÓN EN TIEMPO REAL VÍA SOCKET.IO (Sin doble render ni parpadeo)
  useEffect(() => {
    const handleUsersUpdated = (payload) => {
      const incoming = payload?.user;
      if (incoming?.id && (incoming.fullName || incoming.username)) {
        upsertUserInState(incoming);
        return;
      }
      fetchUsers(false);
    };

    const handleReconnect = () => {
      fetchUsers(false);
    };

    socket.on('users:updated', handleUsersUpdated);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off('users:updated', handleUsersUpdated);
      socket.off('connect', handleReconnect);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // EVALUADOR EN TIEMPO REAL
  useEffect(() => {
    const pwd = userForm.password;
    setPwdReqs({
      length: pwd.length >= 8,
      upper: /[A-Z]/.test(pwd),
      lower: /[a-z]/.test(pwd),
      number: /\d/.test(pwd),
      special: /[\W_]/.test(pwd)
    });
  }, [userForm.password]);

  const isPasswordValid = pwdReqs.length && pwdReqs.upper && pwdReqs.lower && pwdReqs.number && pwdReqs.special;

  const fetchUsers = async (isInitialLoad = false) => {
    if (isInitialLoad) setFetching(true);
    try {
      // 🔥 Cache-busting para evitar respuestas viejas del navegador/PWA
      const res = await client.get('/users', { params: { _t: Date.now() } });
      if (Array.isArray(res.data)) {
        setSystemUsers(res.data);
      }
    } catch (err) {
      if (isInitialLoad) {
        showNotification('error', "Error de red al obtener los usuarios del sistema");
      }
    } finally {
      if (isInitialLoad) setFetching(false);
    }
  };

  const getInitials = (name) => {
    if (!name) return 'US';
    const cleanName = name.trim();
    const words = cleanName.split(/\s+/); 
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return cleanName.substring(0, 2).toUpperCase();
  };

  const handleUserSubmit = async () => {
    // PREVENCIÓN ANTI-DOBLE CLIC (Lock sincrónico antes del backend)
    if (loading) return;

    if (!userForm.fullName || !userForm.username) {
      return showNotification('error', "Nombre completo y nombre de usuario requeridos");
    }
    
    // VALIDACIONES DE CONTRASEÑA FRONTEND
    if (!editingUserId && !userForm.password) {
      return showNotification('error', "La contraseña es obligatoria para nuevos usuarios");
    }
    
    if ((!editingUserId || userForm.password.length > 0) && !isPasswordValid) {
      return showNotification('warning', "La contraseña no cumple con los requisitos de seguridad obligatorios.");
    }

    setLoading(true);
    
    try {
      let savedUser = null;

      if (editingUserId) {
        const response = await client.put(`/users/${editingUserId}`, userForm);
        savedUser = response.data?.user || null;
        if (response.data && response.data.changed === false) {
          showNotification('success', response.data.message);
        } else {
          showNotification('success', response.data.message || "Usuario actualizado exitosamente");
        }
      } else {
        const response = await client.post('/users', userForm);
        savedUser = response.data?.user || null;
        showNotification('success', "¡Personal registrado y credenciales creadas!");
      }

      if (savedUser?.id) {
        upsertUserInState(savedUser);
      } else {
        await fetchUsers(false);
      }

      resetUserForm();
      setMobileView('list');
    } catch (e) {
      showNotification('error', e.response?.data?.message || "Error al procesar la transacción");
    } finally {
      setLoading(false);
    }
  };

  const toggleUserStatus = async (id, currentStatus) => {
    if (actionLoadingId) return; // Anti-doble clic en lista
    setActionLoadingId(id);
    try {
      const nextStatus = !currentStatus;
      const response = await client.put(`/users/${id}`, { isActive: nextStatus });
      const updatedUser = response.data?.user;

      showNotification('success', nextStatus ? "Acceso al POS activado" : "Acceso revocado correctamente");
      setSystemUsers((prev) =>
        prev.map((u) =>
          u.id === id ? { ...u, ...(updatedUser || {}), isActive: nextStatus } : u
        )
      );
    } catch (e) {
      showNotification('error', "No se pudo cambiar el estado de la credencial");
    } finally {
      setActionLoadingId(null);
    }
  };

  const editUser = (usr) => {
    setEditingUserId(usr.id);
    setUserForm({ 
      id: usr.id, 
      fullName: usr.fullName || '', 
      username: usr.username || '', 
      email: usr.email || '', 
      role: usr.role || 'Empleado', 
      isActive: usr.isActive, 
      password: '' 
    }); 
    setShowPassword(false);
    setMobileView('form');
  };

  const resetUserForm = () => {
    setEditingUserId(null);
    setUserForm({ id: '', fullName: '', username: '', email: '', password: '', role: 'Empleado', isActive: true });
    setShowPassword(false);
    setMobileView('list');
  };

  // 🔥 Ordenados por jerarquía de rol: primero Administradores, luego Empleados
  const activeUsers = useMemo(
    () => sortUsersByRole(systemUsers.filter(u => Boolean(u.isActive)), currentUser?.id),
    [systemUsers, currentUser?.id]
  );

  const inactiveUsers = useMemo(
    () => sortUsersByRole(systemUsers.filter(u => !Boolean(u.isActive)), currentUser?.id),
    [systemUsers, currentUser?.id]
  );

  // 🔥 Conteo y listado filtrado por rol (Personal Activo)
  const roleCounts = useMemo(() => {
    const counts = { ALL: activeUsers.length, Administrador: 0, Empleado: 0 };
    activeUsers.forEach((u) => {
      if (u?.role) {
        counts[u.role] = (counts[u.role] || 0) + 1;
      }
    });
    return counts;
  }, [activeUsers]);

  const filteredActiveUsers = useMemo(() => {
    if (selectedRoleFilter === 'ALL') return activeUsers;
    return activeUsers.filter((u) => u.role === selectedRoleFilter);
  }, [activeUsers, selectedRoleFilter]);

  // 🔥 Conteo y listado filtrado por rol (Modal Suspendidos)
  const trashRoleCounts = useMemo(() => {
    const counts = { ALL: inactiveUsers.length, Administrador: 0, Empleado: 0 };
    inactiveUsers.forEach((u) => {
      if (u?.role) {
        counts[u.role] = (counts[u.role] || 0) + 1;
      }
    });
    return counts;
  }, [inactiveUsers]);

  const filteredInactiveUsers = useMemo(() => {
    if (trashRoleFilter === 'ALL') return inactiveUsers;
    return inactiveUsers.filter((u) => u.role === trashRoleFilter);
  }, [inactiveUsers, trashRoleFilter]);

  const getRoleFilterLabel = (filterId) => {
    return ROLE_FILTERS.find((f) => f.id === filterId)?.label || filterId;
  };

  if (fetching) {
    return (
      <div className="h-full w-full flex-1 flex flex-col items-center justify-center overflow-hidden">
        <motion.div
          animate={{ scale: [0.9, 1.1, 0.9], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
          className="w-24 h-24 bg-white dark:bg-gray-800 rounded-[2rem] shadow-xl flex items-center justify-center mb-6 border border-gray-100 dark:border-gray-700 lya:border-lya-border/40"
        >
          <Users size={40} className="text-blue-500 lya:text-lya-primary" />
        </motion.div>
        <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight text-center">
          Cargando Usuarios
        </h2>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-2 flex items-center gap-2 text-center">
          <Loader2 size={16} className="animate-spin text-blue-500 lya:text-lya-primary" /> Sincronizando credenciales y roles...
        </p>
      </div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }} 
      animate={{ opacity: 1, y: 0 }} 
      transition={{ duration: 0.2, ease: "easeOut" }} // 🔥 FIX: Sin transition-all para no chocar con Framer Motion
      className={`flex flex-col w-full ${globalScroll ? 'space-y-6 pb-4' : 'h-full flex-1 overflow-hidden'}`}
    >
      {/* ENCABEZADO PRINCIPAL (Fijo en modo Fijo, libre con la página en modo Libre) */}
      <div className={`shrink-0 bg-white dark:bg-gray-800 lya:bg-lya-surface rounded-[2.5rem] p-5 sm:p-6 shadow-sm border border-gray-100 dark:border-gray-700 lya:border-lya-border/30 flex flex-col sm:flex-row items-center sm:items-start gap-4 ${globalScroll ? '' : 'mb-5 sm:mb-6 z-10'}`}>
        <div className="bg-blue-600 lya:bg-lya-primary p-4 rounded-[1.5rem] text-white shadow-lg shrink-0">
          <Users size={32} />
        </div>
        <div className="text-center sm:text-left flex-1">
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight leading-none">
            Control de Usuarios
          </h1>
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-2 text-justify sm:text-left">
            Administra los accesos al sistema, roles y credenciales para el personal de <strong>𝓛𝔂𝓪</strong>.
          </p>
        </div>
      </div>

      {/* SELECTOR DE VISTA MÓVIL */}
      <div className={`lg:hidden flex bg-gray-200/50 dark:bg-gray-800 lya:bg-lya-surface p-1 rounded-2xl shrink-0 mx-1 ${globalScroll ? '' : 'mb-4'}`}>
        <motion.button 
          whileTap={{ scale: 0.95 }}
          onClick={() => setMobileView('list')}
          className={`flex-1 py-3 text-sm font-bold rounded-[14px] flex items-center justify-center gap-2 transition-colors ${
            mobileView === 'list' 
              ? 'bg-white dark:bg-gray-700 lya:bg-lya-primary text-blue-600 dark:text-blue-400 lya:text-white shadow-sm' 
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
          }`}
        >
          <List size={16} /> Lista
        </motion.button>
        <motion.button 
          whileTap={{ scale: 0.95 }}
          onClick={() => { resetUserForm(); setMobileView('form'); }}
          className={`flex-1 py-3 text-sm font-bold rounded-[14px] flex items-center justify-center gap-2 transition-colors ${
            mobileView === 'form' 
              ? 'bg-white dark:bg-gray-700 lya:bg-lya-primary text-blue-600 dark:text-blue-400 lya:text-white shadow-sm' 
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
          }`}
        >
          <Shield size={16} /> Agregar
        </motion.button>
      </div>

      {/* 🔥 CONTENEDOR PRINCIPAL: Fijo = áreas bloqueadas con scroll interno | Libre = flujo completo con la página */}
      <div className={`flex-1 w-full relative flex flex-col ${globalScroll ? 'space-y-6' : 'min-h-0 overflow-hidden'}`}>
        <div className={`grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 ${globalScroll ? 'items-start' : 'h-full min-h-0 grid-rows-[minmax(0,1fr)] px-0.5 pb-2'}`}>
          
          {/* 🔥 COLUMNA IZQUIERDA: FORMULARIO (Scroll interno en Fijo | Flujo libre sin cortes en Libre) */}
          <div className={`${mobileView === 'form' ? 'flex' : 'hidden'} lg:flex flex-col bg-white dark:bg-gray-800 lya:bg-lya-surface rounded-[2.5rem] shadow-xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 ${globalScroll ? 'h-fit' : 'h-fit self-start max-h-full min-h-0 overflow-hidden'}`}>
            
            {/* Encabezado de la tarjeta */}
            <div className="px-7 pt-7 pb-4 sm:px-8 sm:pt-8 shrink-0">
              <h3 className="font-bold text-gray-800 dark:text-white lya:text-lya-text text-xl flex items-center gap-3 border-b border-gray-50 dark:border-gray-700 lya:border-lya-border/20 pb-4">
                <Shield size={24} className="text-blue-500 lya:text-lya-primary" />
                {editingUserId ? 'Editar Credenciales' : 'Registrar Empleado'}
              </h3>
            </div>
            
            {/* Campos del formulario */}
            <div className={`px-7 py-2 sm:px-8 space-y-5 ${globalScroll ? '' : 'flex-1 min-h-0 overflow-y-auto custom-scrollbar'}`}>
              <div>
                <label className="text-[11px] font-black uppercase text-gray-400 dark:text-gray-500 lya:text-lya-text/60 block ml-2 mb-1.5 flex items-center gap-1">
                  Nombre (Identificar) <Info size={12} title="Este nombre se imprime en el ticket" className="cursor-help" />
                </label>
                <input 
                  type="text" 
                  value={userForm.fullName} 
                  onChange={e => setUserForm({...userForm, fullName: e.target.value})} 
                  placeholder="Ej. Juan Pérez"
                  className="w-full px-5 py-4 bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg rounded-2xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 focus:ring-2 focus:ring-blue-500 lya:focus:ring-lya-primary outline-none transition-all dark:text-white lya:text-lya-text text-sm" 
                />
                <p className="text-[10px] font-medium text-gray-400 ml-2 mt-1 italic">
- Este es el nombre que aparecerá en el ticket ("Atendido por").
                </p>
              </div>

              <div>
                <label className="text-[11px] font-black uppercase text-gray-400 dark:text-gray-500 lya:text-lya-text/60 block ml-2 mb-1.5">
                  Nombre de Usuario (Login)
                </label>
                <input 
                  type="text" 
                  value={userForm.username} 
                  onChange={e => setUserForm({...userForm, username: e.target.value})} 
                  placeholder="Ej. Juanito"
                  className="w-full px-5 py-4 bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg rounded-2xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 focus:ring-2 focus:ring-blue-500 lya:focus:ring-lya-primary outline-none transition-all dark:text-white lya:text-lya-text text-sm font-mono" 
                />
              </div>
              
              <div>
                <label className="text-[11px] font-black uppercase text-gray-400 dark:text-gray-500 lya:text-lya-text/60 block ml-2 mb-1.5 flex items-center gap-1">
                  Correo Electrónico <span className="normal-case font-bold text-gray-400 lya:text-lya-text/40">(Opcional)</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none">
                    <Mail size={18} className="text-gray-400 lya:text-lya-text/40" />
                  </div>
                  <input 
                    type="email" 
                    value={userForm.email} 
                    onChange={e => setUserForm({...userForm, email: e.target.value})} 
                    placeholder="Ej. juan@correo.com (Opcional)"
                    className="w-full pl-12 pr-5 py-4 bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg rounded-2xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 focus:ring-2 focus:ring-blue-500 lya:focus:ring-lya-primary outline-none transition-all dark:text-white lya:text-lya-text text-sm" 
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-black uppercase text-gray-400 dark:text-gray-500 lya:text-lya-text/60 block ml-2 mb-1.5">
                  Contraseña de Acceso
                </label>
                <div className="relative">
                  <input 
                    type={showPassword ? "text" : "password"} 
                    value={userForm.password} 
                    onChange={e => setUserForm({...userForm, password: e.target.value})} 
                    placeholder={editingUserId ? "Dejar vacío para no cambiar" : "Mínimo 8 caracteres"}
                    className="w-full pl-5 pr-12 py-4 bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg rounded-2xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 focus:ring-2 focus:ring-blue-500 lya:focus:ring-lya-primary outline-none transition-all dark:text-white lya:text-lya-text text-sm" 
                  />
                  <button 
                    type="button" 
                    onClick={() => setShowPassword(!showPassword)} 
                    className="absolute inset-y-0 right-0 pr-5 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 lya:hover:text-lya-primary transition-colors outline-none md:hover:scale-105 active:scale-95"
                  >
                    {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>

                <AnimatePresence>
                  {(!editingUserId || userForm.password.length > 0) && (
                    <motion.div
                      initial={{ opacity: 0, height: 0, marginTop: 0 }}
                      animate={{ opacity: 1, height: 'auto', marginTop: 12 }}
                      exit={{ opacity: 0, height: 0, marginTop: 0 }}
                      className="bg-gray-50 dark:bg-gray-800/80 lya:bg-lya-bg/80 rounded-[1.5rem] p-4 border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 shadow-inner overflow-hidden"
                    >
                      <p className="text-[10px] font-black uppercase text-gray-500 dark:text-gray-400 mb-3 tracking-wide">
                        Requisitos de Seguridad
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-1">
                        <RequirementItem isValid={pwdReqs.length} text="Mínimo 8 caracteres" />
                        <RequirementItem isValid={pwdReqs.upper} text="Una mayúscula" />
                        <RequirementItem isValid={pwdReqs.lower} text="Una minúscula" />
                        <RequirementItem isValid={pwdReqs.number} text="Un número" />
                        <RequirementItem isValid={pwdReqs.special} text="Un símbolo (ej. @$!%)" />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="pb-2">
                <label className="text-[11px] font-black uppercase text-gray-400 dark:text-gray-500 lya:text-lya-text/60 block ml-2 mb-1.5">
                  Rol Asignado
                </label>
                <div className="relative">
                  <select 
                    value={userForm.role} 
                    onChange={e => setUserForm({...userForm, role: e.target.value})}
                    className="w-full pl-5 pr-12 py-4 bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg rounded-2xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 outline-none focus:ring-2 focus:ring-blue-500 lya:focus:ring-lya-primary dark:text-white lya:text-lya-text text-sm font-bold appearance-none cursor-pointer"
                  >
                    <option value="Empleado">Empleado</option>
                    <option value="Administrador">Administrador</option>
                  </select>
                  <div className="absolute inset-y-0 right-0 pr-5 flex items-center pointer-events-none">
                    <svg className="w-5 h-5 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M19 9l-7 7-7-7"></path>
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            {/* Botones de acción al pie de la tarjeta */}
            <div className="px-7 pt-4 pb-7 sm:px-8 sm:pb-8 border-t border-gray-50 dark:border-gray-700/80 lya:border-lya-border/20 flex gap-3 shrink-0 bg-white dark:bg-gray-800 lya:bg-lya-surface rounded-b-[2.5rem]">
              <motion.button 
                whileTap={{ scale: 0.95 }}
                onClick={resetUserForm} 
                className={`flex-1 py-4 bg-gray-100 dark:bg-gray-700 lya:bg-lya-bg text-gray-500 dark:text-gray-300 lya:text-lya-text font-bold rounded-2xl text-sm md:hover:bg-gray-200 dark:md:hover:bg-gray-600 transition-colors ${(!editingUserId && mobileView !== 'form') ? 'hidden lg:block' : ''}`}
              >
                Cancelar
              </motion.button>
              <motion.button 
                whileTap={{ scale: 0.95 }}
                onClick={handleUserSubmit} 
                disabled={loading || !userForm.fullName || !userForm.username || (!editingUserId && !userForm.password) || ((!editingUserId || userForm.password.length > 0) && !isPasswordValid)}
                className="flex-[2] py-4 bg-blue-600 md:hover:bg-blue-700 lya:bg-lya-primary lya:md:hover:bg-lya-primary/90 text-white font-bold rounded-2xl text-sm shadow-md transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:md:hover:bg-blue-600"
              >
                {loading ? <><Loader2 className="animate-spin" size={18} /> Procesando...</> : <><Save size={18} /> {editingUserId ? 'Guardar Cambios' : 'Crear Usuario'}</>}
              </motion.button>
            </div>
          </div>

          {/* 🔥 COLUMNA DERECHA: TARJETAS + FILTROS FIJOS (en Fijo) Y SOLO LA LISTA HACE SCROLL */}
          <div className={`${mobileView === 'list' ? 'flex' : 'hidden'} lg:flex flex-col lg:col-span-2 ${globalScroll ? 'space-y-4' : 'h-full min-h-0 overflow-hidden'}`}>
            
            {/* BLOQUE SUPERIOR: Tarjetas de Conteo + Personal Activo + Filtros por Rol (Fijo en modo Fijo, libre en modo Libre) */}
            <div className={globalScroll ? 'space-y-4' : 'shrink-0 space-y-3 sm:space-y-4 px-1 pt-1 pb-3 z-10'}>
              <div className="grid grid-cols-2 gap-4">
                <StatCard 
                  title="Usuarios Activos" 
                  value={activeUsers.length} 
                  icon={UserCheck} 
                  borderClass="border-emerald-500 lya:border-emerald-400" 
                  iconColors={{ bg: "bg-emerald-500 lya:bg-emerald-500", text: "text-emerald-500 lya:text-emerald-500" }} 
                />
                <StatCard 
                  title="Suspendidos (Ocultos)" 
                  value={inactiveUsers.length} 
                  icon={UserX} 
                  borderClass="border-red-500 lya:border-red-400" 
                  iconColors={{ bg: "bg-red-500 lya:bg-red-500", text: "text-red-500 lya:text-red-500" }} 
                  onClick={() => {
                    setTrashRoleFilter('ALL');
                    setIsTrashModalOpen(true);
                  }}
                  isActive={isTrashModalOpen}
                />
              </div>

              <div className="flex items-center justify-between bg-white dark:bg-gray-800 lya:bg-lya-surface px-6 py-4 rounded-2xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/30 shadow-sm">
                <h4 className="text-xs font-black uppercase text-gray-700 dark:text-gray-300 lya:text-lya-text tracking-widest flex items-center gap-2">
                  <Users size={16} className="text-blue-500 lya:text-lya-primary"/> Personal Activo
                </h4>
                <p className="text-[11px] text-gray-400 italic hidden sm:block">Solo usuarios con acceso</p>
              </div>

              {/* 🔥 BARRA DE FILTROS POR ROL (Estilo píldoras de Promociones / Menú) */}
              {activeUsers.length > 0 && (
                <div className="flex items-center gap-2.5 overflow-x-auto hide-scrollbar py-1 px-0.5">
                  {ROLE_FILTERS.map((filter) => {
                    const Icon = filter.icon;
                    const isSelected = selectedRoleFilter === filter.id;
                    const count = roleCounts[filter.id] || 0;

                    return (
                      <motion.button
                        key={filter.id}
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setSelectedRoleFilter(filter.id)}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition-colors outline-none border shrink-0 ${
                          isSelected
                            ? filter.activeClass
                            : 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-600 dark:text-gray-300 lya:text-lya-text/70 border-gray-200/90 dark:border-gray-700 lya:border-lya-border/40 md:hover:border-gray-300 dark:md:hover:border-gray-600 md:hover:text-gray-800 dark:md:hover:text-white lya:md:hover:border-lya-primary/50 lya:md:hover:text-lya-text shadow-sm'
                        }`}
                      >
                        <Icon
                          size={16}
                          strokeWidth={isSelected ? 2.5 : 2}
                          className={isSelected ? filter.activeIconClass : 'text-gray-400 dark:text-gray-500 lya:text-lya-text/50 shrink-0'}
                        />
                        <span>{filter.label}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                            isSelected
                              ? filter.activeBadgeClass
                              : 'bg-gray-100 dark:bg-gray-700 lya:bg-lya-bg text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
                          }`}
                        >
                          {count}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>
            
            {/* BLOQUE INFERIOR: TARJETAS DE USUARIOS (Sin transition-all en cards para eliminar parpadeos) */}
            <div className={globalScroll ? '' : 'flex-1 min-h-0 overflow-y-auto custom-scrollbar px-1 pt-1 pb-4 pr-2'}>
              {activeUsers.length === 0 ? (
                <div className="p-8 text-center bg-gray-50 dark:bg-gray-900/50 lya:bg-lya-bg/50 rounded-[2rem] border-2 border-dashed border-gray-200 dark:border-gray-800 lya:border-lya-border/40">
                  <p className="text-gray-500 dark:text-gray-400 lya:text-lya-text/60 font-bold">No hay usuarios activos. Crea uno en el formulario.</p>
                </div>
              ) : filteredActiveUsers.length === 0 ? (
                <motion.div
                  key={`empty-${selectedRoleFilter}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="p-8 text-center bg-white/80 dark:bg-gray-800/60 lya:bg-lya-surface/70 rounded-[2rem] border-2 border-dashed border-gray-200 dark:border-gray-700 lya:border-lya-border/40 flex flex-col items-center justify-center"
                >
                  <Users size={36} className="text-gray-300 dark:text-gray-600 lya:text-lya-text/30 mb-3" />
                  <p className="text-gray-700 dark:text-gray-300 lya:text-lya-text font-black text-sm">
                    Sin usuarios activos en "{getRoleFilterLabel(selectedRoleFilter)}"
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-1">
                    No hay personal registrado con este rol por el momento.
                  </p>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setSelectedRoleFilter('ALL')}
                    className="mt-4 px-5 py-2 rounded-full bg-gray-100 md:hover:bg-gray-200 dark:bg-gray-700 dark:md:hover:bg-gray-600 lya:bg-lya-bg border border-gray-200 dark:border-gray-600 lya:border-lya-border/40 text-gray-700 dark:text-gray-200 lya:text-lya-text text-xs font-black transition-colors outline-none"
                  >
                    Ver todo el personal
                  </motion.button>
                </motion.div>
              ) : (
                <motion.div
                  key={selectedRoleFilter}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-4 relative"
                >
                  {filteredActiveUsers.map((usr) => {
                    // 🔥 FIX: Identificador Inteligente de Sesión Propia
                    const isMe = currentUser?.id === usr.id;

                    return (
                      <motion.div 
                        key={usr.id}
                        layout="position"
                        transition={{ layout: { duration: 0.22, ease: "easeOut" } }}
                        className={`p-6 rounded-[2rem] border bg-white dark:bg-gray-800 lya:bg-lya-surface shadow-sm relative transition-[background-color,border-color,box-shadow] duration-200 flex flex-col justify-between md:hover:shadow-md border-gray-100 dark:border-gray-700 lya:border-lya-border/40 ${isMe ? 'ring-2 ring-blue-500/50 lya:ring-lya-primary/50' : 'md:hover:border-blue-200 lya:md:hover:border-lya-primary/30'}`}
                      >
                        <div className="flex items-start justify-between mb-5">
                          
                          <div className="flex items-center gap-3.5 pr-2 flex-1 min-w-0">
                            <div className={`w-12 h-12 rounded-[1.2rem] flex items-center justify-center text-sm font-black text-white shadow-sm shrink-0 ${
                              usr.role === 'Administrador' 
                                ? 'bg-purple-600 dark:bg-purple-500'
                                : 'bg-blue-600 lya:bg-lya-primary'
                            }`}>
                              {getInitials(usr.fullName)}
                            </div>
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-2">
                                <h4 className="text-sm font-bold text-gray-900 dark:text-white lya:text-lya-text leading-tight truncate">
                                  {usr.fullName}
                                </h4>
                                {/* 🔥 ETIQUETA DORADA PARA EL USUARIO ACTUAL */}
                                {isMe && (
                                  <span className="bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 lya:bg-lya-primary/20 lya:text-lya-primary px-1.5 py-0.5 rounded text-[9px] uppercase font-black tracking-wider shrink-0">
                                    (Tú)
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-gray-500 dark:text-gray-400 lya:text-lya-text/60 font-medium mt-0.5 truncate">
                                @{usr.username}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-col gap-1.5 shrink-0 ml-2">
                            {/* 🔥 BLOQUEO DE BOTONES PARA EL USUARIO ACTUAL */}
                            <motion.button 
                              whileTap={!isMe ? { scale: 0.9 } : {}}
                              onClick={() => !isMe && editUser(usr)} 
                              disabled={actionLoadingId === usr.id || isMe}
                              className={`p-2.5 rounded-xl transition-colors border border-gray-100 dark:border-gray-600 lya:border-lya-border/40 ${
                                isMe 
                                  ? 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-300 dark:text-gray-600 lya:text-lya-text/20 cursor-not-allowed' 
                                  : 'bg-gray-50 md:hover:bg-blue-50 dark:bg-gray-700 dark:md:hover:bg-gray-600 lya:bg-lya-bg text-blue-500 lya:text-lya-primary disabled:opacity-50'
                              }`} 
                              title={isMe ? "No puedes editar tu propio perfil aquí" : "Editar usuario"}
                            >
                              <Edit2 size={16} />
                            </motion.button>
                            <motion.button 
                              whileTap={!isMe ? { scale: 0.9 } : {}}
                              onClick={() => !isMe && toggleUserStatus(usr.id, usr.isActive)} 
                              disabled={actionLoadingId === usr.id || isMe}
                              className={`p-2.5 rounded-xl transition-colors border border-gray-100 dark:border-gray-600 lya:border-lya-border/40 flex items-center justify-center ${
                                isMe 
                                  ? 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-300 dark:text-gray-600 lya:text-lya-text/20 cursor-not-allowed' 
                                  : 'bg-gray-50 dark:bg-gray-700 lya:bg-lya-bg text-red-500 md:hover:bg-red-50 dark:md:hover:bg-gray-600 disabled:opacity-50'
                              }`} 
                              title={isMe ? "Por seguridad, no puedes suspender tu propia cuenta" : "Desactivar Acceso"}
                            >
                              {actionLoadingId === usr.id ? <Loader2 size={16} className="animate-spin text-gray-500" /> : <UserX size={16} />}
                            </motion.button>
                          </div>
                        </div>

                        {usr.email && (
                          <div className="mb-4 text-[11px] font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/70 flex items-center gap-2 bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg rounded-xl px-3 py-2 border border-gray-100 dark:border-gray-700 lya:border-lya-border/20">
                            <Mail size={14} className="shrink-0" /> <span className="truncate">{usr.email}</span>
                          </div>
                        )}

                        <div className="pt-4 border-t border-gray-100 dark:border-gray-700/80 lya:border-lya-border/20 flex items-center justify-between">
                          <span className={`text-[10px] font-black uppercase px-3 py-1.5 rounded-xl border ${
                            usr.role === 'Administrador' 
                              ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:border-purple-800/50' 
                              : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800/50 lya:bg-lya-primary/10 lya:text-lya-primary lya:border-lya-primary/30'
                          }`}>
                            {usr.role}
                          </span>
                          <div className="flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-900/20 lya:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-800/50 lya:border-emerald-500/20 px-3 py-1.5 rounded-xl">
                            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-[10px] font-black tracking-wide text-emerald-600 dark:text-emerald-400">
                              ACTIVO
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </motion.div>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* 🔥 FIX: createPortal para evitar el hueco arriba, y bg-gray-900/40 para igualar el color claro de Gastos */}
      {createPortal(
        <AnimatePresence>
          {isTrashModalOpen && (
            <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }} 
                exit={{ opacity: 0 }} 
                transition={{ duration: 0.2, ease: "easeOut" }} // 🔥 FIX
                onClick={() => setIsTrashModalOpen(false)} 
                className="absolute inset-0 bg-gray-900/40 dark:bg-black/60 lya:bg-lya-dark/50 backdrop-blur-sm transition-colors" 
              />
              
              <motion.div 
                initial={{ scale: 0.95, opacity: 0, y: 20 }} 
                animate={{ scale: 1, opacity: 1, y: 0 }} 
                exit={{ scale: 0.95, opacity: 0, y: 20 }} 
                transition={{ duration: 0.2, ease: "easeOut" }} // 🔥 FIX: Modal suave sin rebote
                className="bg-white dark:bg-gray-900 lya:bg-lya-surface w-full max-w-4xl rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[85vh] border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 relative z-10 transition-colors"
              >
                <div className="p-6 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex justify-between items-center bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg/50">
                  <div className="flex items-center gap-3">
                    <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-2xl text-red-500">
                      <UserX size={28} />
                    </div>
                    <div>
                      <h3 className="text-xl font-black text-gray-800 dark:text-gray-100 lya:text-lya-text">Usuarios Suspendidos</h3>
                      <p className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5">Personal con acceso bloqueado al sistema</p>
                    </div>
                  </div>
                  <motion.button 
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setIsTrashModalOpen(false)} 
                    className="p-2.5 text-gray-400 md:hover:text-gray-700 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 dark:hover:text-white lya:bg-lya-bg lya:text-lya-text/40 lya:hover:text-lya-text lya:hover:bg-lya-border/30 rounded-xl transition-colors"
                  >
                    <X size={24} strokeWidth={2.5} />
                  </motion.button>
                </div>

                {/* 🔥 BARRA DE FILTROS POR ROL EN SUSPENDIDOS */}
                {inactiveUsers.length > 0 && (
                  <div className="px-6 py-2.5 bg-gray-50/80 dark:bg-gray-900/90 lya:bg-lya-bg/70 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shrink-0">
                    <div className="flex items-center gap-2.5 overflow-x-auto hide-scrollbar py-1.5 px-0.5">
                      {ROLE_FILTERS.map((filter) => {
                        const Icon = filter.icon;
                        const isSelected = trashRoleFilter === filter.id;
                        const count = trashRoleCounts[filter.id] || 0;

                        return (
                          <motion.button
                            key={filter.id}
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            onClick={() => setTrashRoleFilter(filter.id)}
                            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors outline-none border shrink-0 ${
                              isSelected
                                ? filter.activeClass
                                : 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-600 dark:text-gray-300 lya:text-lya-text/70 border-gray-200/90 dark:border-gray-700 lya:border-lya-border/40 md:hover:border-gray-300 dark:md:hover:border-gray-600 md:hover:text-gray-800 dark:md:hover:text-white lya:md:hover:border-lya-primary/50 lya:md:hover:text-lya-text shadow-sm'
                            }`}
                          >
                            <Icon
                              size={15}
                              strokeWidth={isSelected ? 2.5 : 2}
                              className={isSelected ? filter.activeIconClass : 'text-gray-400 dark:text-gray-500 lya:text-lya-text/50 shrink-0'}
                            />
                            <span>{filter.label}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                                isSelected
                                  ? filter.activeBadgeClass
                                  : 'bg-gray-100 dark:bg-gray-700 lya:bg-lya-bg text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
                              }`}
                            >
                              {count}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar bg-gray-50/30 dark:bg-gray-950/20 lya:bg-lya-bg/30">
                  {inactiveUsers.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-10 text-center">
                      <div className="bg-gray-100 dark:bg-gray-800 lya:bg-lya-surface p-6 rounded-[2rem] shadow-inner mb-4 transition-colors">
                        <UserCheck size={40} className="text-gray-300 dark:text-gray-700 lya:text-lya-text/30" strokeWidth={1.5} />
                      </div>
                      <p className="text-gray-500 dark:text-gray-400 font-bold">No hay personal suspendido en este momento.</p>
                    </div>
                  ) : filteredInactiveUsers.length === 0 ? (
                    <motion.div
                      key={`trash-empty-${trashRoleFilter}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="flex flex-col items-center justify-center p-10 text-center"
                    >
                      <div className="bg-gray-100 dark:bg-gray-800 lya:bg-lya-surface p-5 rounded-[2rem] shadow-inner mb-4 transition-colors">
                        <UserX size={36} className="text-gray-300 dark:text-gray-700 lya:text-lya-text/30" strokeWidth={1.5} />
                      </div>
                      <p className="text-gray-600 dark:text-gray-300 lya:text-lya-text font-black text-sm">
                        No hay usuarios suspendidos en "{getRoleFilterLabel(trashRoleFilter)}".
                      </p>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setTrashRoleFilter('ALL')}
                        className="mt-4 px-5 py-2 rounded-full bg-white md:hover:bg-gray-100 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 text-gray-700 dark:text-gray-200 lya:text-lya-text text-xs font-black shadow-sm transition-colors outline-none"
                      >
                        Ver todos los suspendidos
                      </motion.button>
                    </motion.div>
                  ) : (
                    <motion.div
                      key={trashRoleFilter}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="grid grid-cols-1 gap-4 relative"
                    >
                      {filteredInactiveUsers.map((usr) => {
                        const isMe = currentUser?.id === usr.id;
                        return (
                          <motion.div 
                            key={usr.id}
                            layout="position"
                            transition={{ layout: { duration: 0.22, ease: "easeOut" } }}
                            className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-5 bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[1.5rem] shadow-sm border border-red-100 dark:border-red-900/30 lya:border-red-500/20 opacity-80 md:hover:opacity-100 transition-[background-color,border-color,opacity,box-shadow] duration-200 gap-4"
                          >
                            
                            <div className="flex items-center gap-4 flex-1 min-w-0 pr-2">
                              <div className="h-12 w-12 flex-shrink-0 rounded-[1.25rem] bg-gray-400 dark:bg-gray-700 flex items-center justify-center border border-gray-200 dark:border-gray-600 text-white font-black text-sm">
                                {getInitials(usr.fullName)}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <h4 className="font-bold text-base text-gray-800 dark:text-gray-200 lya:text-lya-text truncate">{usr.fullName}</h4>
                                  {isMe && (
                                    <span className="bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 lya:bg-lya-primary/20 lya:text-lya-primary px-1.5 py-0.5 rounded text-[9px] uppercase font-black tracking-wider shrink-0">
                                      (Tú)
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-gray-500 mt-0.5 truncate">@{usr.username} • {usr.role}</p>
                              </div>
                            </div>
                            
                            <div className="flex gap-2 shrink-0 w-full sm:w-auto justify-end border-t sm:border-t-0 border-gray-100 dark:border-gray-800 pt-3 sm:pt-0 mt-2 sm:mt-0">
                              <motion.button 
                                whileTap={!isMe ? { scale: 0.95 } : {}}
                                onClick={() => {
                                  if (!isMe) {
                                    editUser(usr);
                                    setIsTrashModalOpen(false);
                                  }
                                }} 
                                disabled={actionLoadingId === usr.id || isMe}
                                className={`p-2.5 rounded-xl transition-colors border border-gray-100 dark:border-gray-600 lya:border-lya-border/40 ${
                                  isMe 
                                    ? 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-300 dark:text-gray-600 lya:text-lya-text/20 cursor-not-allowed' 
                                    : 'bg-gray-50 md:hover:bg-blue-50 dark:bg-gray-700 dark:md:hover:bg-gray-600 lya:bg-lya-bg text-blue-500 disabled:opacity-50'
                                }`} 
                                title={isMe ? "No puedes editar tu propio perfil aquí" : "Editar usuario"}
                              >
                                <Edit2 size={16} />
                              </motion.button>
                              <motion.button 
                                whileTap={!isMe ? { scale: 0.95 } : {}}
                                onClick={() => !isMe && toggleUserStatus(usr.id, usr.isActive)}
                                disabled={actionLoadingId === usr.id || isMe}
                                className={`flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors ${
                                  isMe 
                                    ? 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-300 dark:text-gray-600 lya:text-lya-text/20 cursor-not-allowed' 
                                    : 'bg-emerald-50 text-emerald-600 md:hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-400 dark:md:hover:bg-emerald-900/40 disabled:opacity-50'
                                }`}
                              >
                                {actionLoadingId === usr.id ? <Loader2 size={16} className="animate-spin" /> : <UserCheck size={16} />}
                                <span>
                                  {actionLoadingId === usr.id ? 'Restaurando...' : 'Restaurar'}
                                </span>
                              </motion.button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </motion.div>
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </motion.div>
  );
};