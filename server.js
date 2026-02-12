require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const nodemailer = require('nodemailer');

const app = express();

// --- MIDDLEWARES ---
app.use(cors());
app.use(express.json());

// --- CONEXÃO BANCO (NEON) ---
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// --- CONFIGURAÇÃO NODEMAILER ---
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER, 
    pass: process.env.EMAIL_PASS 
  }
});

// --- ROTA TESTE ---
app.get('/', (req, res) => res.send('Voyage API - Online 🚀'));

// --- ROTAS DE AUTENTICAÇÃO ---
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  try {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    const query = `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email`;
    const result = await pool.query(query, [name, email, passwordHash]);
    res.status(201).json({ success: true, user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Erro no registro.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(400).json({ error: 'Credenciais inválidas.' });
    }
    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '1d' });
    res.json({ success: true, token, user: { id: user.id, name: user.name, email: user.email } });
  } catch (err) {
    res.status(500).json({ error: 'Erro no login.' });
  }
});

// --- ROTA DE RESERVAS (DO SEU NOVO ARQUIVO) ---
app.post('/api/bookings', async (req, res) => {
  const { fullName, email, checkIn, checkOut, guests, roomType, specialRequests } = req.body;

  if (!fullName || !email || !checkIn || !checkOut) {
    return res.status(400).json({ success: false, error: 'Campos obrigatórios faltando.' });
  }

  try {
    const query = `
      INSERT INTO bookings (full_name, email, check_in, check_out, guests, room_type, special_requests)
      VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *;
    `;
    const values = [fullName, email, checkIn, checkOut, guests, roomType, specialRequests];
    const result = await pool.query(query, values);
    
    // E-mail Profissional
    const mailOptions = {
      from: `"Voyage Hotel Sanctuary" <${process.env.EMAIL_USER}>`,
      to: email, 
      subject: 'Reservation Confirmed - Your Sanctuary Awaits',
      html: `<div style="font-family: serif; padding: 40px; border: 1px solid #f0f0f0;">
               <h1>Reservation Confirmed</h1>
               <p>Dear ${fullName}, your stay for ${roomType} is confirmed.</p>
             </div>`
    };

    transporter.sendMail(mailOptions).catch(err => console.error('Erro e-mail:', err));

    res.status(201).json({ success: true, message: 'Reserva e e-mail enviados!', data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Erro na reserva.' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Servidor Voyage unificado na porta ${PORT}`));