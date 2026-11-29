import bcrypt from 'bcryptjs';
import User from './User.model.js';
// 🔥 IMPORTACIÓN DEL SOCKET AÑADIDA
import { getIO } from '../../config/socket.js';

// ============================================================================
// HELPER: ENVÍO DE CORREOS VÍA API HTTP (Puerto 443 - Bypassea bloqueos de Render)
// ============================================================================
const sendEmailViaHTTP = async (targetEmail, subject, htmlContent) => {
  if (!process.env.BREVO_API_KEY) {
    console.warn("⚠️ No se encontró BREVO_API_KEY. Envío de correo omitido.");
    return;
  }

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': process.env.BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: "Punto de Venta 𝓛𝔂𝓪", email: "poscafpastlya@gmail.com" }, 
        to: [{ email: targetEmail }],
        subject: subject,
        htmlContent: htmlContent
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error("🔴 Error de Brevo API:", errorData);
    } else {
      console.log(`✅ Correo HTTP enviado exitosamente a ${targetEmail}`);
    }
  } catch (error) {
    console.error("🔴 Error de red enviando correo HTTP:", error.message);
  }
};

// ============================================================================
// HELPER: VALIDACIÓN DE SEGURIDAD (Política Estricta)
// ============================================================================
const isValidPassword = (password) => {
  // Min 8 chars, 1 mayúscula, 1 minúscula, 1 número, 1 símbolo especial
  const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
  return regex.test(password);
};

// GET: Obtener todos los usuarios
export const getUsers = async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: ['id', 'fullName', 'username', 'email', 'role', 'isActive', 'createdAt']
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener usuarios', error: error.message });
  }
};

// POST: Crear un nuevo usuario
export const createUser = async (req, res) => {
  try {
    const { fullName, username, email, password, role } = req.body;

    const existingUser = await User.findOne({ where: { username } });
    if (existingUser) {
      return res.status(400).json({ message: 'El nombre de usuario ya está en uso.' });
    }

    if (!isValidPassword(password)) {
      return res.status(400).json({ 
        message: 'La contraseña no cumple con las políticas de seguridad requeridas.' 
      });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // 🔥 FIX: Convertimos string vacío a null para que la Base de Datos no exija formato de correo
    const parsedEmail = email && email.trim() !== '' ? email.trim() : null;

    const newUser = await User.create({
      fullName,
      username,
      email: parsedEmail,
      password: hashedPassword,
      role: role || 'Empleado'
    });

    const safeUser = {
      id: newUser.id,
      fullName: newUser.fullName,
      username: newUser.username,
      email: newUser.email,
      role: newUser.role,
      isActive: newUser.isActive,
      createdAt: newUser.createdAt
    };

    // 🔥 TIEMPO REAL: Notificar a todas las pantallas de Control de Usuarios
    try {
      const io = getIO();
      io.emit('users:updated', { action: 'created', user: safeUser });
    } catch (err) {
      console.warn("⚠️ Socket.io no está listo para emitir users:updated.");
    }

    // 🔥 Solo intentamos mandar correo SI realmente escribió uno
    if (parsedEmail) {
      const htmlTemplate = `
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #ea580c; text-align: center;">¡Hola, ${fullName}!</h2>
          <p style="font-size: 14px; color: #475569; line-height: 1.5; text-align: justify;">
            Se ha creado tu cuenta en el Sistema de Punto de Venta de <b>Pastelería y Cafetería <span style="font-family: serif; font-size: 16px;">𝓛𝔂𝓪</span></b>. Estas son tus credenciales de acceso:
          </p>
          <div style="background-color: #f8fafc; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 5px 0; font-size: 14px;"><b>Usuario:</b> ${username}</p>
            <p style="margin: 5px 0; font-size: 14px;"><b>Contraseña:</b> <span style="font-family: monospace; font-size: 16px; background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${password}</span></p>
            <p style="margin: 5px 0; font-size: 14px;"><b>Rol Asignado:</b> ${role || 'Empleado'}</p>
          </div>
          <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-top: 30px;">
            Conserve este correo en un lugar seguro.
          </p>
        </div>
      `;
      sendEmailViaHTTP(parsedEmail, '¡Bienvenido al equipo de 𝓛𝔂𝓪! - Tus credenciales de acceso', htmlTemplate);
    }

    res.status(201).json({
      message: parsedEmail 
        ? 'Usuario creado exitosamente. Se enviaron las credenciales por correo.'
        : 'Usuario creado exitosamente.', // Mensaje limpio si no hubo correo
      user: safeUser
    });
  } catch (error) {
    res.status(500).json({ message: 'Error al crear usuario', error: error.message });
  }
};

// PUT: Actualizar un usuario existente y notificar por correo
export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { fullName, username, email, password, role, isActive } = req.body;

    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({ message: 'Usuario no encontrado.' });
    }

    let passwordChanged = false;
    let changesMade = false;

    // 🔥 FIX: Solo tocamos el correo si realmente vino en la petición (protege el toggle de suspensión)
    const hasEmailField = email !== undefined;
    const parsedEmail = hasEmailField
      ? (email && email.trim() !== '' ? email.trim() : null)
      : user.email;

    if (fullName && fullName !== user.fullName) { user.fullName = fullName; changesMade = true; }
    if (username && username !== user.username) { user.username = username; changesMade = true; }
    if (hasEmailField && parsedEmail !== user.email) { user.email = parsedEmail; changesMade = true; }
    if (role && role !== user.role) { user.role = role; changesMade = true; }
    if (isActive !== undefined && isActive !== user.isActive) { user.isActive = isActive; changesMade = true; }

    // 🔥 Si la cuenta pasa a desactivada, liberamos también su dispositivo en BD
    if (!user.isActive && (user.currentDeviceId || user.sessionExpiresAt)) {
      user.currentDeviceId = null;
      user.sessionExpiresAt = null;
    }

    if (password) {
      if (!isValidPassword(password)) {
        return res.status(400).json({ 
          message: 'La nueva contraseña no cumple con las políticas de seguridad requeridas.' 
        });
      }
      const salt = await bcrypt.genSalt(10);
      user.password = await bcrypt.hash(password, salt);
      passwordChanged = true;
      changesMade = true;
    }

    const safeUser = {
      id: user.id,
      fullName: user.fullName,
      username: user.username,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt
    };

    if (!changesMade) {
      return res.json({ 
        changed: false, 
        message: 'No se detectaron cambios. No se envió ninguna notificación.',
        user: safeUser
      });
    }

    await user.save();

    // 🔥 TIEMPO REAL: Kickout si se suspende, actualización de sesión si sigue activo, y broadcast al panel
    try {
      const io = getIO();
      if (!user.isActive) {
        io.to(`user_${user.id}`).emit('auth:kickout', { userId: user.id });
      } else {
        io.to(`user_${user.id}`).emit('auth:profile_updated', { user: safeUser });
      }
      io.emit('users:updated', { action: 'updated', user: safeUser });
    } catch (err) {
      console.warn("⚠️ Socket.io no está listo para emitir eventos de usuario.");
    }

    const targetEmail = user.email; 
    
    // Solo enviamos correo si se guardó uno válido
    if (changesMade && targetEmail) {
      const htmlTemplate = `
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #ea580c; text-align: center;">¡Hola, ${user.fullName}!</h2>
          <p style="font-size: 14px; color: #475569; line-height: 1.5; text-align: justify;">
            El administrador ha actualizado la información de tu cuenta en el Sistema de <b>Pastelería y Cafetería <span style="font-family: serif; font-size: 16px;">𝓛𝔂𝓪</span></b>. Aquí están tus datos vigentes:
          </p>
          <div style="background-color: #f8fafc; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 5px 0; font-size: 14px;"><b>Usuario / Login:</b> ${user.username}</p>
            ${passwordChanged ? `<p style="margin: 5px 0; font-size: 14px;"><b>Nueva Contraseña:</b> <span style="font-family: monospace; font-size: 16px; background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${password}</span></p>` : `<p style="margin: 5px 0; font-size: 14px; color: #64748b;"><i>La contraseña no fue modificada.</i></p>`}
            <p style="margin: 5px 0; font-size: 14px;"><b>Rol Asignado:</b> ${user.role}</p>
            <p style="margin: 5px 0; font-size: 14px;"><b>Estado de la Cuenta:</b> ${user.isActive ? '<span style="color: #10b981; font-weight: bold;">Activo</span>' : '<span style="color: #ef4444; font-weight: bold;">Suspendido</span>'}</p>
          </div>
          <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-top: 30px;">
            Si no reconoces estos cambios o tienes problemas para entrar a tu turno, acércate al administrador.
          </p>
        </div>
      `;
      sendEmailViaHTTP(targetEmail, 'Actualización de tu cuenta en 𝓛𝔂𝓪', htmlTemplate);
    }

    res.json({
      changed: true,
      message: 'Usuario actualizado exitosamente.',
      user: safeUser
    });
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar usuario', error: error.message });
  }
};

// DELETE: Eliminación lógica
export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({ message: 'Usuario no encontrado.' });
    }

    user.isActive = false;
    user.currentDeviceId = null;
    user.sessionExpiresAt = null;
    await user.save();

    // 🔥 TIEMPO REAL: Kickout al usuario y actualización del panel de Personal
    try {
      const io = getIO();
      io.to(`user_${user.id}`).emit('auth:kickout', { userId: user.id });
      io.emit('users:updated', { action: 'deleted', user: { id: user.id, isActive: user.isActive } });
    } catch (err) {
      console.warn("⚠️ Socket.io no está listo para emitir eventos de desactivación.");
    }

    res.json({ message: 'Usuario desactivado correctamente', user: { id: user.id, isActive: user.isActive } });
  } catch (error) {
    res.status(500).json({ message: 'Error al desactivar el usuario', error: error.message });
  }
};