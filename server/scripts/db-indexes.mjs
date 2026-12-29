import mongoose from 'mongoose';
import env from '../src/config/env.js';
import { verifyDatabaseIndexes } from '../src/config/db.js';
import '../src/models/User.js';
import '../src/models/GoogleOAuthAttempt.js';
import '../src/models/Project.js';
import '../src/models/UploadedFile.js';
import '../src/models/DocumentContent.js';
import '../src/models/Presentation.js';
import '../src/models/Slide.js';
import '../src/models/VisualAssetCatalog.js';

try {
  await mongoose.connect(env.db.uri, {
    autoCreate: false,
    autoIndex: false,
    serverSelectionTimeoutMS: 5_000,
  });
  if (process.argv.includes('--apply')) {
    for (const model of Object.values(mongoose.models)) await model.createIndexes();
  }
  await verifyDatabaseIndexes();
  console.log('Required database indexes verified.');
} catch (error) {
  console.error(`Database index check failed (${error.name}). Check permissions, existing indexes, and duplicate values.`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
