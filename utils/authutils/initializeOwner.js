import User from '../../modals/User.js'
import config from '../../config/authindex.js';
import { hashPassword } from './crypto.js';



export const ensureOwnerInit = async () => {
  const ownerEmail = config.owner.email;
  const ownerPwd = config.owner.password;
  if (!ownerEmail || !ownerPwd) {
    console.log('No owner credentials in .env — skipping owner init');
    return;
  }

  const existing = await User.findOne({ email: ownerEmail });
  if (existing) {
    console.log('Owner already exists');
    return;
  }

  const hashed = await hashPassword(ownerPwd);
  await User.create({
    email: ownerEmail,
    passwordHash: hashed,
    isVerified: true,
    role: 'owner',
    
  });
  console.log(`Owner created: ${ownerEmail}`);
};
