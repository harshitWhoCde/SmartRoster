import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { hashPassword } from '../services/authService.js';
import { ROLES } from '../utils/constants.js';

async function seedAdmin() {
  const email = env.SEED_ADMIN_EMAIL;
  const password = env.SEED_ADMIN_PASSWORD;
  const name = env.SEED_ADMIN_NAME || 'Operations Admin';

  if (!email || !password) {
    console.error(
      'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be configured in server/.env'
    );
    process.exit(1);
  }

  try {
    await connectDB();
    const existing = await User.findOne({ email: email.toLowerCase() }).lean();
    if (existing) {
      console.log(`Admin account already exists for ${email}`);
      return;
    }

    const passwordHash = await hashPassword(password);
    await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: ROLES.ADMIN,
      isActive: true,
    });

    console.log(`Initial admin account created for ${email}`);
  } catch (error) {
    console.error('Failed to seed admin account:', error.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

seedAdmin();
