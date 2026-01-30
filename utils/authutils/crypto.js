import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from "jsonwebtoken";


export const genNumericOTP = (len = 6) => {
  const min = 10 ** (len - 1);
  return String(Math.floor(min + Math.random() * 9 * min));
};

export const hashOTP = (otp) => {
  return crypto.createHash('sha256').update(String(otp)).digest('hex');
};

export const genRandomToken = (size = 48) => {
  return crypto.randomBytes(size).toString('hex');
};

export const hashToken = (token) => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

export const hashPassword = async (pwd) => {
    if (!pwd) throw new Error("password is required for hashing.");
  try {
    const salt = await bcrypt.genSalt(12);
    return bcrypt.hash(pwd, salt);
  } catch (error) {
     throw new Error("Error hashing Password: " + error.message);
  }
};

export const comparePassword = async (pwd, hash) => {
  return bcrypt.compare(pwd, hash);
};



export const generateAccessToken = (userId, role, roleVersion) => {  //, roleVersion
  return jwt.sign(
    { sub: userId, role, roleVersion},   //roleVersion 
    process.env.ACCESS_SECRET,
    { expiresIn: process.env.ACCESS_EXPIRES_IN }  
  );
};

export const generateRefreshToken = (userId, role, roleVersion) => { //roleVersion
  return jwt.sign(
    { sub: userId, role, roleVersion},  // roleVersion
    process.env.REFRESH_SECRET,
    { expiresIn: process.env.REFRESH_EXPIRES_DAYS }  
  );
};


// export const getRefreshExpiryDate = () => {
//   const days = (process.env.REFRESH_EXPIRES_DAYS || 20);
//   return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
// };

export const getRefreshExpiryDate = () => {
  let days = parseInt(process.env.REFRESH_EXPIRES_DAYS, 10);
  if (isNaN(days) || days <= 0) days = 20; // fallback
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
};



export const getAccessExpiryDate=()=>{
  const minutes=15;
  return new Date(Date.now() + minutes * 60 * 1000);
}


export const generateCookies=(res,token,expiresIn,paths , tokenName)=>{
res.cookie(tokenName,token,{
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      expires:expiresIn ,
      path: paths // you may restrict to /auth/refresh in prod
    })
}



