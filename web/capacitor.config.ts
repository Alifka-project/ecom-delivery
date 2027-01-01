import type { CapacitorConfig } from '@capacitor/cli';

// Android build: set VITE_API_URL in web/.env.production to your deployed API
// (e.g. https://api.yourdomain.com) before running `npm run android:sync`.
const config: CapacitorConfig = {
  appId: 'com.martly.app',
  appName: 'Martly',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
