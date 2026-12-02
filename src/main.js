import { createRouter } from './router.js';
import { createAppUI } from './ui.js';

async function bootstrap() {
  const root = document.getElementById('app');
  if (!root) return;

  try {
    const response = await fetch('./content.json');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const content = await response.json();

    let appUI = null;
    const router = createRouter((route) => {
      appUI?.renderRoute(route);
    });

    appUI = createAppUI({ root, content, router });
    router.start();
  } catch (err) {
    root.innerHTML = `
      <div class="error-state" role="alert">
        <h1>تعذر تحميل بيانات المنصة</h1>
        <p>تأكد من وجود ملف <code>public/content.json</code> وإعادة تحميل الصفحة.</p>
      </div>
    `;
    console.error('Failed to initialize Decoded:', err);
  }
}

bootstrap();
