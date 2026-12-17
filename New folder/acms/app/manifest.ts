import type {MetadataRoute} from 'next';

/** Web App Manifest (PWA). مسیر: /manifest.webmanifest */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'ACMS | سامانه مدیریت خدمات کنسولی افغانستان',
    short_name: 'ACMS',
    description: 'سامانه مدیریت خدمات کنسولی افغانستان',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    dir: 'rtl',
    lang: 'fa',
    background_color: '#0f3d2e',
    theme_color: '#0f3d2e',
    icons: [
      {src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
      {src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
      {src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
    ],
  };
}
