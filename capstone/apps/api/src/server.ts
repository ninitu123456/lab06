import mongoose from 'mongoose';
import { createApp } from './app.js';
import { loadEnv } from './env.js';
import { createCloudinarySigner } from './lib/cloudinary.js';
import { createFirebaseVerifier } from './lib/firebaseAdmin.js';
import { createPusherPublisher } from './lib/pusher.js';
import { createAuthGuard } from './middleware/auth.js';
import { createMongoDossierRepository } from './repositories/mongoDossierRepository.js';

const env = loadEnv(process.env);

const app = createApp({
  authGuard: createAuthGuard(createFirebaseVerifier(env.FIREBASE_PROJECT_ID)),
  signMedia: createCloudinarySigner({
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
    folder: env.CLOUDINARY_FOLDER,
  }),
  publisher: createPusherPublisher({
    appId: env.PUSHER_APP_ID,
    key: env.PUSHER_KEY,
    secret: env.PUSHER_SECRET,
    cluster: env.PUSHER_CLUSTER,
  }),
  dossiers: createMongoDossierRepository(),
});

// Mongoose 8: không còn useNewUrlParser / useUnifiedTopology, không callback.
await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
console.error('[pulse-api] MongoDB connected');

app.listen(env.PORT, env.HOST, () => {
  console.error(`[pulse-api] listening on http://${env.HOST}:${env.PORT}`);
});