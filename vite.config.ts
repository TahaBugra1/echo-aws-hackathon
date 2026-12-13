import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Assets at the site root: Amplify zip uploads have failed to serve files from subfolders.
export default defineConfig({ plugins: [react()], build: { assetsDir: '' } });
