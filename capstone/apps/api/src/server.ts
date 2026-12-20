import mongoose from 'mongoose';
import { createApp } from './app.js';
import { loadEnv } from './env.js';
import { createFirebaseVerifier } from './lib/firebaseAdmin.js';
import { createAuthGuard } from './middleware/auth.js';

const env = loadEnv(process.env);

const app = createApp({
  authGuard: createAuthGuard(createFirebaseVerifier(env.FIREBASE_PROJECT_ID)),
});

// Mongoose 8: không còn useNewUrlParser / useUnifiedTopology, không callback.
await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
console.error('[pulse-api] MongoDB connected');

app.listen(env.PORT, env.HOST, () => {
  console.error(`[pulse-api] listening on http://${env.HOST}:${env.PORT}`);
});