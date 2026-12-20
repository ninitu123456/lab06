import mongoose from 'mongoose';
import { createApp } from './app.js';
import { loadEnv } from './env.js';
import { createCloudinarySigner } from './lib/cloudinary.js';
import { createFirebaseVerifier } from './lib/firebaseAdmin.js';
import { createPusherPublisher } from './lib/pusher.js';
import { createAuthGuard } from './middleware/auth.js';
import { startPetitionStream } from './realtime/petitionStream.js';
import { createMongoDossierRepository } from './repositories/mongoDossierRepository.js';
import { createMongoPetitionRepository, prepareMongoPetitions } from './repositories/mongoPetitionRepository.js';
import { createMongoReelRepository } from './repositories/mongoReelRepository.js';

const env = loadEnv(process.env);

const publisher = createPusherPublisher({
  appId: env.PUSHER_APP_ID,
  key: env.PUSHER_KEY,
  secret: env.PUSHER_SECRET,
  cluster: env.PUSHER_CLUSTER,
});

const app = createApp({
  authGuard: createAuthGuard(createFirebaseVerifier(env.FIREBASE_PROJECT_ID)),
  signMedia: createCloudinarySigner({
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
    folder: env.CLOUDINARY_FOLDER,
  }),
  publisher,
  dossiers: createMongoDossierRepository(),
  petitions: createMongoPetitionRepository(),
  reels: createMongoReelRepository(),
});

// Mongoose 8: không còn useNewUrlParser / useUnifiedTopology, không callback.
await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
console.error('[pulse-api] MongoDB connected');

await prepareMongoPetitions();
const stopPetitionStream = startPetitionStream(publisher);

const server = app.listen(env.PORT, env.HOST, () => {
  console.error(`[pulse-api] listening on http://${env.HOST}:${env.PORT}`);
});

// Tắt gọn (tsx watch restart, Railway redeploy): đóng HTTP, change stream, rồi kết nối DB.
async function shutdown(signal: string) {
  console.error(`[pulse-api] ${signal} received, shutting down`);
  server.close();
  await stopPetitionStream().catch(() => {});
  await mongoose.disconnect();
  process.exit(0);
}
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));