'use client';
import { apiUrl, downloadFromApi } from '@/lib/api.js';

/* Export/download link pointing at the Express API.
 * href is the absolute API URL (right-click / copy link still work);
 * a normal click fetches the file with credentials + x-guest-id and
 * saves it as a blob, since cross-origin `download` anchors cannot
 * send headers and ignore the download attribute. UI is unchanged. */
export default function ApiDownloadLink({ path, filename, className, children }) {
  async function onClick(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    try {
      await downloadFromApi(path, filename);
    } catch (err) {
      window.dispatchEvent(new CustomEvent('aureve-toast', {
        detail: { message: err.message || 'Download failed', type: 'error', id: Date.now() + Math.random() },
      }));
    }
  }
  return (
    <a className={className} href={apiUrl(path)} onClick={onClick}>{children}</a>
  );
}
