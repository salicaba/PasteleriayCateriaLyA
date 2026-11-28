import jwt from 'jsonwebtoken';
import User from '../modules/users/User.model.js';

export const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Acceso denegado. Token no proporcionado.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // 🔥 INTERCEPCIÓN EN TIEMPO REAL
    const user = await User.findByPk(decoded.id);

    // 🔥 KILL-SWITCH PERFECTO: Mandamos isKickout en true
    if (!user || !user.isActive) {
      return res.status(403).json({ 
        message: 'Tu cuenta ha sido desactivada por el Administrador. Sesión revocada.',
        isKickout: true 
      });
    }

    // 🔥 VALIDACIÓN DE SESIÓN ACTIVA EN SERVIDOR (Evita tokens viejos si otro equipo ya tomó la sesión tras expirar)
    if (decoded.deviceId && user.currentDeviceId && user.currentDeviceId !== decoded.deviceId) {
      return res.status(401).json({
        message: 'Tu sesión fue cerrada o iniciada en otro dispositivo.',
        isKickout: false
      });
    }

    if (user.sessionExpiresAt && new Date(user.sessionExpiresAt) <= new Date()) {
      return res.status(401).json({
        message: 'Tu sesión de 24 horas ha expirado por seguridad. Vuelve a ingresar.',
        isKickout: false
      });
    }

    req.user = {
      id: user.id,
      role: user.role,
      username: user.username,
      fullName: user.fullName
    }; 
    
    next();
  } catch (error) {
    return res.status(401).json({ 
      message: 'Token inválido o expirado.',
      isKickout: false 
    });
  }
};