import dotenv from 'dotenv';
dotenv.config();

export default {
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  },
  jwt: {
    accessSecret: process.env.ACCESS_SECRET,
    accessExpiresIn: process.env.ACCESS_EXPIRES_IN || '60m',
    refreshExpiresDays: Number(process.env.REFRESH_EXPIRES_DAYS)
  },
  owner: {
    email: process.env.OWNER_EMAIL,
    password: process.env.OWNER_PASSWORD
  },
  Otpexpiremin: 5,
  OtpTTLmin: 60
};
